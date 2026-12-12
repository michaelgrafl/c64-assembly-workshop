// The "paused here" predictions against the emulator: for each instruction of a program that
// exercises every addressing mode, what `predict` says must be what the machine then does.
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble } from '../../assembler';
import { createMachine, type Machine } from '../../emulator';
import { loadRoms } from '../../emulator/roms-node';
import { stepInstruction } from '../../runtime/debug';
import { bootToReady, launch, launchPlan } from '../../runtime/launch';
import { decode, labelLookup } from './disasm';
import { changes, explain, flag, KNOWN_ROUTINES, predict, whereIs, type Flag } from './explain';

let m: Machine;
let roms: Awaited<ReturnType<typeof loadRoms>>;
beforeAll(async () => {
  roms = await loadRoms();
  m = await createMachine(roms);
  bootToReady(m);
});

const PROGRAM = `
        * = $c000
start:  sei
        lda #$7f
        sta $dc0d
        lda $dc0d
        lda #$00
        sta $fb
        lda #$c8
        sta $fc         ; ($fb) -> $c800
        ldx #$05
        ldy #$03
        lda #$80
        lda #$00
        lda $c800
        lda $c800,x
        lda $c8fe,x
        lda $c800,y
        lda $fb
        lda $f6,x
        lda ($f6,x)
        lda ($fb),y
        ldx $f8,y
        ldx $c800,y
        ldy $c800,x
        ldy $f6,x
        ldx #$05
        ldy #$03
        lda #$42
        sta $c900
        sta $c900,x
        sta $c900,y
        sta ($f6,x)
        sta ($fb),y
        stx $c901
        stx $f0,y
        sty $c902
        sty $f0,x
        tax
        tay
        txa
        tya
        tsx
        txs
        ldx #$00
        dex
        inx
        iny
        dey
        ldx #$ff
        inx
        ldx #$02
        inc $c903
        dec $c903
        dec $c903
        inc $c900,x
        dec $fd
        inc $f8,x
        lda #$10
        cmp #$10
        cmp #$05
        cmp #$20
        cmp $c800
        cmp ($fb),y
        cpx #$02
        cpx #$03
        cpy $c801
        and #$0f
        ora #$f1
        eor #$ff
        and $c800
        clc
        adc #$10
        sec
        adc #$7f
        sbc #$01
        clc
        sbc #$80
        adc $c801
        lda #$81
        asl a
        lsr a
        rol a
        ror a
        ror a
        asl $c904
        lsr $c904
        rol $c904,x
        ror $fd
        bit $c800
        bit $c801
        bit $fb
        sec
        cld
        clv
        lda #$33
        pha
        php
        lda #$00
        pla
        plp
        lda #$01
        bne b1
b1:     beq b2
        lda #$00
        beq b2
b2:     bne b3
        clc
        bcc b3
b3:     bcs b4
        sec
        bcs b4
b4:     bcc b5
        lda #$80
        bmi b5
b5:     bpl b6
        lda #$01
        bpl b6
b6:     bmi b7
        clv
        bvc b7
b7:     bvs b8
        bit $c801       ; V = 1
        bvs b8
b8:     bvc b8
        jmp j1
j1:     jmp ($caff)     ; NMOS: reads $caff and $ca00, not $cb00
back:   jsr sub
        lda #>r1
        pha
        lda #<r1
        pha
        php
        rti
r1:     nop
done:   jmp done
sub:    ldx #$07
        rts

        * = $c600
jtarget: jmp back

        * = $c800
        .byte $3c, $c1, $80, $00, $81, $55, $aa, $0f, $f0, $01, $fe

        * = $ca00
        .byte >jtarget
        * = $caff
        .byte <jtarget, $00
`;

describe('predict', () => {
  it('agrees with the emulator on every instruction of a program using every mode', () => {
    const r = assemble({ 'p.asm': PROGRAM }, 'p.asm');
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    launch(m, r.prg!, launchPlan(r)!);
    m.setBreakpoints([r.labels.start!]);
    expect(m.runFrames(60)).toBe('breakpoint');
    m.setBreakpoints([]);
    const peek = (a: number) => m.read(a & 0xffff, 1)[0]!;
    let steps = 0;
    const mnemonics = new Set<string>();
    const problems: string[] = [];
    while (m.cpu().pc !== r.labels.done && steps < 2000) {
      const c0 = m.cpu();
      const d = decode(c0.pc, m.read(c0.pc, 3));
      const p = predict(d, c0, peek);
      // The sentence must not throw, and must not leave holes.
      const said = explain(d, c0, peek, labelLookup(r.labels));
      expect(said).not.toMatch(/undefined|NaN|null|\$\s|from \./);
      stepInstruction(m);
      const c1 = m.cpu();
      const at = `$${c0.pc.toString(16)} ${d.mnemonic}`;
      if (p.next !== undefined && c1.pc !== p.next)
        problems.push(`${at}: next ${c1.pc} ≠ ${p.next}`);
      for (const [k, v] of Object.entries(p.regs ?? {})) {
        if (c1[k as 'a'] !== v) problems.push(`${at}: ${k} ${c1[k as 'a']} ≠ ${v}`);
      }
      for (const [f, v] of Object.entries(p.flags ?? {})) {
        if (flag(c1.flags, f as Flag) !== v) problems.push(`${at}: ${f} ≠ ${v}`);
      }
      // I/O registers ($D000-$DFFF) do not read back what was written ($DC0D reads the
      // interrupt flags), so only RAM writes can be checked by reading.
      const io = p.write && p.write.addr >= 0xd000 && p.write.addr < 0xe000;
      if (p.write && !io && peek(p.write.addr) !== p.write.value) problems.push(`${at}: write`);
      mnemonics.add(d.mnemonic);
      steps++;
    }
    expect(problems).toEqual([]);
    expect(m.cpu().pc).toBe(r.labels.done);
    expect(mnemonics.size).toBeGreaterThan(50);
  });

  it('explains the lesson 2.4 off-by-one: bne with X = 0 and Z set falls through', () => {
    const cpu = {
      a: 1,
      x: 0,
      y: 0,
      sp: 0xf6,
      pc: 0x0824,
      flags: 0x22,
      cycles: 0,
      atBoundary: true,
    };
    const d = decode(0x0824, [0xd0, 0xf8, 0x60]);
    const labels = labelLookup({ colour: 0x081e });
    expect(explain(d, cpu, () => null, labels)).toBe(
      'Z = 1 → the branch is not taken: the CPU goes on at $0826.',
    );
    const before = { ...cpu, x: 1, flags: 0x20 };
    expect(changes(cpu, before)).toEqual(['X = $00', 'Z = 1']);
  });

  it('says so when it needs memory the status does not have', () => {
    const cpu = {
      a: 1,
      x: 0,
      y: 2,
      sp: 0xf6,
      pc: 0xc000,
      flags: 0x20,
      cycles: 0,
      atBoundary: true,
    };
    const d = decode(0xc000, [0xb1, 0xfb, 0]); // lda ($fb),y
    expect(predict(d, cpu, () => null).regs).toBeUndefined();
    expect(
      explain(
        d,
        cpu,
        () => null,
        () => null,
      ),
    ).toBe('lda loads A from ($FB),y.');
  });
});

describe('whereIs and known routines', () => {
  it('follows the banking at $01', () => {
    m.restore(m.snapshot());
    bootToReady(m);
    const port = m.read(0x01, 1)[0]!;
    expect(port & 7).toBe(7);
    // The CPU sees the ROMs where whereIs says they are.
    expect(m.read(0xe000, 16)).toEqual(roms.kernal.subarray(0, 16));
    expect(m.read(0xa000, 16)).toEqual(roms.basic.subarray(0, 16));
    expect(whereIs(0xe5cd, port)).toBe('the KERNAL ROM');
    expect(whereIs(0xa7ae, port)).toBe('the BASIC ROM');
    // With LORAM clear (as `lda #$36 : sta $01` does) BASIC is replaced by RAM.
    m.write(0x01, new Uint8Array([port & ~1]));
    expect(m.read(0xa000, 16)).toEqual(m.readRam(0xa000, 16));
    expect(whereIs(0xa7ae, port & ~1)).toBe('RAM outside your program');
    expect(whereIs(0xe5cd, port & ~1)).toBe('the KERNAL ROM');
    expect(whereIs(0x0900, port)).toBe('RAM outside your program');
  });

  it('names the KERNAL entry points it claims to know', () => {
    bootToReady(m);
    const word = (a: number) => m.read(a, 1)[0]! | (m.read(a + 1, 1)[0]! << 8);
    expect(word(0xfffe)).toBe(0xff48); // the 6502 IRQ vector points to the KERNAL entry
    expect(word(0x0314)).toBe(0xea31); // which jumps through $0314 to the standard handler
    expect(Object.keys(KNOWN_ROUTINES).map(Number).sort()).toEqual([0xea31, 0xff48, 0xffd2]);
  });
});
