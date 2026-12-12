// T-060: a program that hooks an interrupt and returns to BASIC. Its handler keeps running; the
// debugger must still get into it (Run to my code, breakpoints, Step). Real Machine, real ROMs.
import { beforeAll, describe, expect, it } from 'vitest';
import { assembleProgram } from '../checks';
import { createMachine, type Machine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { HOOK_VECTORS, MachineHost } from './host';
import { launchPlan } from './launch';
import type { MachineStatus } from './protocol';

let m: Machine;
beforeAll(async () => {
  m = await createMachine(await loadRoms());
});

const ENTRY = 0x0810;

/** Points the KERNAL's IRQ vector at its handler, which chains to the KERNAL's ($EA31). */
const HOOK_IRQ = `
        * = $0810
        sei
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        cli
        rts
irq:    inc $d020
        jmp $ea31
`;

/** A raster interrupt at line $80; the CIA's timer interrupt is switched off. */
const RASTER = `
        * = $0810
        sei
        lda #$7f
        sta $dc0d
        lda $dc0d
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        lda #$80
        sta $d012
        lda $d011
        and #$7f
        sta $d011
        lda #$01
        sta $d01a
        cli
        rts
irq:    lda #$01
        sta $d019
        inc $d020
        jmp $ea81
`;

/** Returns without hooking anything. */
const PLAIN = `
        * = $0810
        lda #1
        sta $d020
        rts
`;

function setup(source: string) {
  let time = 0;
  const statuses: MachineStatus[] = [];
  const host = new MachineHost(
    m,
    (msg) => {
      if (msg.type === 'status') statuses.push(msg.status);
    },
    () => time,
  );
  host.init();
  const r = assembleProgram({ 'main.asm': source }, 'main.asm', ENTRY);
  expect(r.ok).toBe(true);
  const plan = launchPlan(r)!;
  const label = (name: string) => r.labels[name]!;
  const addrs = r.listing.filter((l) => l.mnemonic && l.address !== null).map((l) => l.address!);
  host.handle({ op: 'setSource', addrs });
  const tick = (ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      time += 20;
      host.tick();
    }
  };
  const last = () => statuses.at(-1)!;
  /** Launch, let it run until it has returned to BASIC, and pause. */
  const launchAndReturn = () => {
    host.handle({ op: 'launch', prg: r.prg!, plan, start: { entry: ENTRY } });
    tick(200);
    expect(last().program?.returned).toBe(true);
    host.handle({ op: 'pause' });
  };
  return { host, r, label, tick, last, launchAndReturn };
}

const word = (addr: number) => {
  const b = m.read(addr, 2);
  return b[0]! | (b[1]! << 8);
};

describe('the interrupt vectors (verified against "Mapping the Commodore 64")', () => {
  it('hold the KERNAL defaults after boot, and the KERNAL IRQ entry jumps through $0314', () => {
    setup(PLAIN); // boots
    expect(word(0x0314)).toBe(0xea31); // CINV: IRQ
    expect(word(0x0316)).toBe(0xfe66); // CBINV: BRK
    expect(word(0x0318)).toBe(0xfe47); // NMINV: NMI
    expect(word(0xfffa)).toBe(0xfe43); // NMI (ROM)
    expect(word(0xfffc)).toBe(0xfce2); // RESET (ROM)
    expect(word(0xfffe)).toBe(0xff48); // IRQ/BRK (ROM)
    // $FF48: pha, txa, pha, tya, pha, tsx, lda $0104,x, and #$10, beq +3, jmp ($0316), jmp ($0314)
    expect([...m.read(0xff48, 19)]).toEqual([
      0x48, 0x8a, 0x48, 0x98, 0x48, 0xba, 0xbd, 0x04, 0x01, 0x29, 0x10, 0xf0, 0x03, 0x6c, 0x16,
      0x03, 0x6c, 0x14, 0x03,
    ]);
    expect(HOOK_VECTORS).toContain(0x0314);
  });
});

describe('a program that hooks $0314 and returns', () => {
  it('reports the hook, and its handler keeps running after the return', () => {
    const { last, label, launchAndReturn } = setup(HOOK_IRQ);
    const border0 = m.read(0xd020, 1)[0]! & 0x0f;
    launchAndReturn();
    expect(last().program?.hook).toEqual({ vector: 0x0314, address: label('irq') });
    // The handler ran about 10 times in 200 ms: the border colour moved on.
    expect(m.read(0xd020, 1)[0]! & 0x0f).not.toBe(border0);
  });

  it('Run to my code stops in the handler; Step, Over and Back work there', () => {
    const { host, last, label, launchAndReturn } = setup(HOOK_IRQ);
    launchAndReturn();
    const info = host.handle({ op: 'runToSource' });
    expect(info).toMatchObject({ kind: 'source', stop: 'step' });
    expect(last().cpu.pc).toBe(label('irq'));
    const border = m.read(0xd020, 1)[0]!;
    host.handle({ op: 'stepInto' }); // inc $d020
    expect(last().cpu.pc).toBe(label('irq') + 3);
    expect(m.read(0xd020, 1)[0]! & 0x0f).toBe((border + 1) & 0x0f);
    host.handle({ op: 'stepOver' }); // jmp $ea31: one instruction, into the KERNAL
    expect(last().cpu.pc).toBe(0xea31);
    expect(last().program?.returned).toBe(true);
    // From the KERNAL, Run to my code waits for the next interrupt: the handler again.
    host.handle({ op: 'runToSource' });
    expect(last().cpu.pc).toBe(label('irq'));
    expect(last().stop).toBe('step');
    expect(host.handle({ op: 'stepBack' })).toBe(true);
    expect(last().cpu.pc).toBe(0xea31);
    expect(host.handle({ op: 'stepBack' })).toBe(true);
    expect(last().cpu.pc).toBe(label('irq') + 3);
    // To rts has nothing to do: the program's last rts has run.
    expect(host.handle({ op: 'runToReturn' })).toBeNull();
    expect(last().running).toBe(false);
  });

  it('a breakpoint in the handler stops free running after the return', () => {
    const { host, last, label, tick, launchAndReturn } = setup(HOOK_IRQ);
    launchAndReturn();
    host.handle({ op: 'setBreakpoints', addrs: [label('irq') + 3] });
    host.handle({ op: 'run' });
    tick(60);
    expect(last().running).toBe(false);
    expect(last().stop).toBe('breakpoint');
    expect(last().cpu.pc).toBe(label('irq') + 3);
    // And again at the next interrupt, a frame later.
    const frames = last().frames;
    host.handle({ op: 'run' });
    tick(60);
    expect(last().stop).toBe('breakpoint');
    expect(last().cpu.pc).toBe(label('irq') + 3);
    expect(last().frames - frames).toBeLessThanOrEqual(2);
  });

  it('a breakpoint in the handler stops a debugger move too', () => {
    const { host, last, label, launchAndReturn } = setup(HOOK_IRQ);
    launchAndReturn();
    // Only the handler's second instruction has a breakpoint, and the move's own goal (a source
    // line) is not in the handler: the breakpoint is what stops it.
    host.handle({ op: 'setSource', addrs: [ENTRY] });
    host.handle({ op: 'setBreakpoints', addrs: [label('irq') + 3] });
    const info = host.handle({ op: 'runToSource' });
    expect(info).toMatchObject({ kind: 'source', stop: 'breakpoint' });
    expect(last().cpu.pc).toBe(label('irq') + 3);
  });
});

describe('a raster interrupt that returns', () => {
  it('is reached again at its raster line, and acknowledges it', () => {
    const { host, last, label, launchAndReturn } = setup(RASTER);
    launchAndReturn();
    expect(last().program?.hook).toEqual({ vector: 0x0314, address: label('irq') });
    host.handle({ op: 'runToSource' });
    expect(last().cpu.pc).toBe(label('irq'));
    // The VIC-II raised it at line $80 (the KERNAL's entry code at $FF48 has run since).
    expect(last().raster.line).toBe(0x80);
    expect(m.read(0xd019, 1)[0]! & 0x01).toBe(1); // raster interrupt flag set ...
    host.handle({ op: 'stepInto' });
    host.handle({ op: 'stepInto' }); // sta $d019
    expect(m.read(0xd019, 1)[0]! & 0x01).toBe(0); // ... and cleared by writing 1 to it
    // The next stop in the handler is a frame later, at the same line.
    host.handle({ op: 'stepInto' });
    host.handle({ op: 'stepInto' }); // jmp $ea81
    expect(last().cpu.pc).toBe(0xea81);
    const cycles = last().cpu.cycles;
    host.handle({ op: 'runToSource' });
    expect(last().cpu.pc).toBe(label('irq'));
    expect(last().raster.line).toBe(0x80);
    expect(last().cpu.cycles - cycles).toBeLessThan(19656);
  });
});

describe('no hook', () => {
  it('a program that leaves the vectors alone has none', () => {
    const { last, launchAndReturn } = setup(PLAIN);
    launchAndReturn();
    expect(last().program?.hook).toBeNull();
  });

  it('a hook before the program returned is reported too', () => {
    const { host, r, last, label } = setup(HOOK_IRQ);
    host.handle({
      op: 'launch',
      prg: r.prg!,
      plan: launchPlan(r)!,
      start: { entry: ENTRY, pause: true },
    });
    expect(last().program?.hook).toBeNull();
    for (let i = 0; i < 5; i++) host.handle({ op: 'stepInto' }); // sei .. sta $0315
    expect(last().program?.hook).toEqual({ vector: 0x0314, address: label('irq') });
    expect(last().program?.returned).toBe(false);
  });
});
