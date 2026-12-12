// Every official opcode's cycle count, measured in the emulator, against the table in cycles.ts.
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble, OPCODES, type Mnemonic, type Mode } from '../../assembler';
import { BRANCHES } from '../../assembler/opcodes';
import { createMachine, type Machine } from '../../emulator';
import { loadRoms } from '../../emulator/roms-node';
import { stepInstruction } from '../../runtime/debug';
import { bootToReady, launch, launchPlan } from '../../runtime/launch';
import { branchTakenCycles, cycleLabel, timing } from './cycles';
import { decode } from './disasm';

let m: Machine;
beforeAll(async () => {
  m = await createMachine(await loadRoms());
  bootToReady(m);
});

// Data the cases use (written before they run):
//   $FB/$FC  pointer to $80F0 for (zp,x) with X = 0 and (zp),y
//   $FD      zero-page operand
//   $8000    absolute operand; $80F0 + X/Y = $8110 crosses into the next page with X/Y = $20
//   $8200    jmp ($8200) pointer;  $8300 = $40 so `bit $8300` sets V
const OPERAND: Record<Mode, string> = {
  imp: '',
  acc: 'a',
  imm: '#$01',
  zp: '$fd',
  zpx: '$fd,x',
  zpy: '$fd,y',
  abs: '$8000',
  absx: '$80f0,x',
  absy: '$80f0,y',
  ind: '($8200)',
  indx: '($fb,x)',
  indy: '($fb),y',
  rel: '',
};
const FLAG_SETUP: Record<string, [taken: string, notTaken: string]> = {
  bpl: ['lda #$01', 'lda #$80'],
  bmi: ['lda #$80', 'lda #$01'],
  bvc: ['clv', 'bit $8300'],
  bvs: ['bit $8300', 'clv'],
  bcc: ['clc', 'sec'],
  bcs: ['sec', 'clc'],
  bne: ['lda #$01', 'lda #$00'],
  beq: ['lda #$00', 'lda #$01'],
};

interface Case {
  label: string;
  what: string;
  expected: number;
}

function buildProgram(): { source: string; cases: Case[] } {
  const main: string[] = [];
  const far: string[] = [];
  const cases: Case[] = [];
  let n = 0;
  const add = (insn: string, expected: number, setup: string[] = [], after: string[] = []) => {
    const label = `t${n++}`;
    main.push(...setup, `${label}: ${insn}`, ...after);
    cases.push({ label, what: `${insn} (${setup.join('; ') || 'no setup'})`, expected });
  };

  let farPage = 0x90;
  for (const [mnemonic, modes] of Object.entries(OPCODES) as [Mnemonic, Record<Mode, number>][]) {
    for (const mode of Object.keys(modes) as Mode[]) {
      const t = timing(mnemonic, mode);
      if (BRANCHES.has(mnemonic)) {
        const [taken, notTaken] = FLAG_SETUP[mnemonic]!;
        const nx = `n${n}`;
        add(`${mnemonic} ${nx}`, 2, [notTaken], [`${nx}: nop`]);
        const tx = `x${n}`;
        add(`${mnemonic} ${tx}`, 3, [taken], [`${tx}: nop`]);
        // Taken into the next page: the branch at $xxFD, its target at $xx+1 01.
        const p = farPage++ << 8;
        const back = `back${n}`;
        const label = `t${n++}`;
        main.push(`        jmp go${label}`, `${back}: nop`);
        far.push(
          `        * = $${(p + 0xf0).toString(16)}`,
          `go${label}: ${taken}`,
          `        jmp ${label}`,
          `        * = $${(p + 0xfd).toString(16)}`,
          `${label}: ${mnemonic} far${label}`,
          `        * = $${(p + 0x101).toString(16)}`,
          `far${label}: jmp ${back}`,
        );
        cases.push({ label, what: `${mnemonic} taken across a page`, expected: 4 });
        expect(branchTakenCycles(p + 0xfd, p + 0x101)).toBe(4);
        continue;
      }
      const insn = `${mnemonic} ${OPERAND[mode]}`.trim();
      if (mnemonic === 'jmp' && mode === 'abs') add(`jmp j${n}`, t.base, [], [`j${n}: nop`]);
      else if (mnemonic === 'jmp') add(insn, t.base, [], [`ji: nop`]);
      else if (mnemonic === 'jsr') add('jsr subrts', t.base);
      else if (mnemonic === 'rts')
        continue; // measured in subrts, called by the jsr case
      else if (mnemonic === 'rti') {
        const r = `r${n}`;
        add('rti', t.base, [`lda #>${r}`, 'pha', `lda #<${r}`, 'pha', 'php'], [`${r}: nop`]);
      } else if (mnemonic === 'brk') add('brk', t.base, [], ['nop', 'brkret: nop']);
      else if (mnemonic === 'pla' || mnemonic === 'plp') add(insn, t.base, ['pha']);
      else if (mnemonic === 'txs') add(insn, t.base, ['tsx']);
      else if (mnemonic === 'cli') add(insn, t.base, [], ['sei']);
      else if (mode === 'absx' || mode === 'absy' || mode === 'indy') {
        const reg = mode === 'absx' ? 'ldx' : 'ldy';
        add(insn, t.base, [`${reg} #$00`]);
        add(insn, t.base + (t.pageCross ? 1 : 0), [`${reg} #$20`]);
      } else add(insn, t.base, ['ldx #$00', 'ldy #$00']);
    }
  }
  const source = [
    '        * = $c000',
    'start:  sei',
    '        lda #$7f',
    '        sta $dc0d       ; no CIA interrupts',
    '        sta $dd0d',
    '        lda $dc0d',
    '        lda $dd0d',
    '        lda #$0b        ; screen off: no bad lines steal cycles',
    '        sta $d011',
    'wait:   lda $d012',
    '        bne wait',
    'wait2:  lda $d012',
    '        bne wait2',
    'measure: nop',
    ...main,
    'done:   jmp done',
    'subrts: rts',
    ...far,
  ].join('\n');
  // The rts in subrts is measured each time jsr calls it.
  cases.push({ label: 'subrts', what: 'rts', expected: 6 });
  return { source, cases };
}

describe('cycle table', () => {
  it('matches the emulator for all 151 opcodes, page crossings and branches', () => {
    const { source, cases } = buildProgram();
    const r = assemble({ 'cycles.asm': source }, 'cycles.asm');
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const opcodes = new Set(
      r.listing.filter((l) => l.mnemonic && l.address! < 0xc000 + 0x1000).map((l) => l.bytes[0]),
    );
    expect(opcodes.size).toBe(151);

    launch(m, r.prg!, launchPlan(r)!);
    m.setBreakpoints([r.labels.measure!]);
    expect(m.runFrames(60)).toBe('breakpoint');
    m.setBreakpoints([]);
    m.write(0x00fb, new Uint8Array([0xf0, 0x80]));
    m.write(0x8200, new Uint8Array([r.labels.ji! & 0xff, r.labels.ji! >> 8]));
    m.write(0x8300, new Uint8Array([0x40]));
    m.write(0x0316, new Uint8Array([r.labels.brkret! & 0xff, r.labels.brkret! >> 8]));

    const byAddr = new Map(cases.map((c) => [r.labels[c.label]!, c]));
    const measured = new Map<string, number[]>();
    for (let i = 0; i < 100000 && m.cpu().pc !== r.labels.done; i++) {
      const c0 = m.cpu();
      stepInstruction(m);
      const c = byAddr.get(c0.pc);
      if (c) measured.set(c.label, [...(measured.get(c.label) ?? []), m.cpu().cycles - c0.cycles]);
    }
    expect(m.cpu().pc).toBe(r.labels.done);
    const wrong = cases
      .filter((c) => measured.get(c.label)?.some((v) => v !== c.expected) ?? true)
      .map((c) => `${c.what}: table ${c.expected}, emulator ${measured.get(c.label)}`);
    expect(wrong).toEqual([]);
  });
});

describe('cycleLabel', () => {
  it('shows branches as taken/not taken and indexed reads with a +', () => {
    expect(cycleLabel(decode(0x0824, [0xd0, 0xf8]))?.text).toBe('3/2'); // bne colour
    expect(cycleLabel(decode(0x08fd, [0xd0, 0x02]))?.text).toBe('4/2'); // into $0901
    expect(cycleLabel(decode(0x0814, [0x9d, 0x00, 0x04]))?.text).toBe('5'); // sta $0400,x
    expect(cycleLabel(decode(0x0814, [0xbd, 0x00, 0x04]))?.text).toBe('4+'); // lda $0400,x
    expect(cycleLabel(decode(0x0812, [0xa9, 0x51]))?.text).toBe('2');
    expect(cycleLabel(decode(0, [0x02]))).toBeNull(); // JAM
  });
});
