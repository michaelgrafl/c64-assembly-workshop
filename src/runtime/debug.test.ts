// The debugger's machine side on the real emulator: stepping, interrupts, step over, step back.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble, type AssembleResult } from '../assembler';
import { createMachine, type Machine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import {
  applyDiff,
  Debugger,
  HISTORY_MAX_MOVES,
  isInterruptEntry,
  reverseDiff,
  SYNC_BUDGET_CYCLES,
} from './debug';
import { assembleProgram } from '../checks/program';
import { MachineHost } from './host';
import { bootToReady, launch, launchPlan } from './launch';
import { MEM_WRITTEN, type MachineStatus } from './protocol';

/** Lesson 2.4 from design/mockups/2-debug-tutor.html: colour the row white, counting down. */
export const COLOUR_PROGRAM = `; 2.4  Now colour the row white, counting DOWN
        * = $0810

start:  ldx #$00
loop:   lda #$51
        sta $0400,x
        inx
        cpx #40
        bne loop

        ldx #40           ; start at the far end
colour: lda #$01          ; white
        sta $d800,x       ; colour RAM
        dex               ; Z set at 0
        bne colour

        rts
`;

const Z = 0x02;
let m: Machine;
let boot: Uint8Array;

beforeAll(async () => {
  m = await createMachine(await loadRoms());
  bootToReady(m);
  boot = m.snapshot();
});

function sourceAddrs(r: AssembleResult): number[] {
  return r.listing.filter((l) => l.mnemonic && l.address !== null).map((l) => l.address!);
}

/** Launch `src` from the boot state and run until the CPU is at `stopAt`. */
function start(src: string, stopAt: number): { r: AssembleResult; dbg: Debugger } {
  m.restore(boot);
  const r = assemble({ 'main.asm': src }, 'main.asm');
  expect(r.ok).toBe(true);
  launch(m, r.prg!, launchPlan(r)!);
  m.setBreakpoints([stopAt]);
  expect(m.runFrames(20)).toBe('breakpoint');
  m.setBreakpoints([]);
  expect(m.cpu().pc).toBe(stopAt);
  const dbg = new Debugger(m);
  dbg.setSource(sourceAddrs(r));
  return { r, dbg };
}

const same = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

describe('reverse diffs', () => {
  it('turn the newer snapshot back into the older one', () => {
    const older = new Uint8Array(5000).map((_, i) => (i * 7) & 0xff);
    const newer = older.slice();
    for (const i of [0, 3, 4, 10, 11, 12, 2000, 4999]) newer[i] ^= 0x5a;
    const d = reverseDiff(older, newer);
    expect(d.offsets.length).toBeLessThanOrEqual(4);
    applyDiff(newer, d);
    expect(same(newer, older)).toBe(true);
  });

  it('are empty for equal snapshots', () => {
    const a = new Uint8Array(100);
    expect(reverseDiff(a, a.slice()).data.length).toBe(0);
  });
});

describe('Debugger on lesson 2.4', () => {
  it('stepping stops on bne with X = 0 and Z set; step back restores every earlier state', () => {
    const { dbg } = start(COLOUR_PROGRAM, 0x0824); // bne colour, first time: X = $27
    expect(m.cpu().x).toBe(0x27);
    const states: Uint8Array[] = [];
    // Step through the loop until the CPU waits on bne with X = 0.
    for (let i = 0; i < 39 * 4; i++) {
      states.push(m.snapshot());
      const info = dbg.start('into');
      expect(info).toMatchObject({ kind: 'into', stop: 'step', instructions: 1 });
      if (m.cpu().pc === 0x0824 && m.cpu().x === 0) break;
    }
    const cpu = m.cpu();
    expect(cpu.pc).toBe(0x0824);
    expect(cpu.x).toBe(0);
    expect(cpu.flags & Z).toBe(Z);
    expect(dbg.status().back).toBe(states.length);
    const atBne = m.snapshot();

    // Not taken: the next step goes to rts.
    expect(dbg.start('into')!.stop).toBe('step');
    expect(m.cpu().pc).toBe(0x0826);

    // Back: exactly the state on bne again, and so on for every earlier step.
    expect(dbg.back()).toBe(true);
    expect(same(m.snapshot(), atBne)).toBe(true);
    expect(m.cpu()).toEqual(cpu);
    for (let i = states.length - 1; i >= 0; i--) {
      expect(dbg.back()).toBe(true);
      expect(same(m.snapshot(), states[i]!)).toBe(true);
    }
    expect(dbg.back()).toBe(false);
    expect(m.cpu().x).toBe(0x27);
  });

  it('traces each instruction with the registers after it and its cycles', () => {
    const { dbg } = start(COLOUR_PROGRAM, 0x081e); // lda #$01
    for (let i = 0; i < 4; i++) dbg.start('into');
    const t = dbg.getTrace().filter((e) => e.kind === 'insn');
    expect(t.map((e) => e.pc)).toEqual([0x081e, 0x0820, 0x0823, 0x0824]);
    expect(t[0]!.bytes).toEqual([0xa9, 0x01, 0x9d]);
    expect(t[0]!.a).toBe(1);
    expect(t[2]!.x).toBe(t[1]!.x - 1);
    // Cycles come from the emulator's counter; with no VIC-II stealing these are the book values.
    expect(t.every((e) => e.cycles >= 2)).toBe(true);
    dbg.back();
    expect(dbg.getTrace().filter((e) => e.kind === 'insn').length).toBe(3);
  });

  it('keeps at most HISTORY_MAX_MOVES moves', () => {
    const { dbg } = start(COLOUR_PROGRAM, 0x0812);
    for (let i = 0; i < HISTORY_MAX_MOVES + 5; i++) {
      if (m.cpu().pc === 0x0826) break; // stay inside the program
      dbg.start('into');
    }
    expect(dbg.status().back).toBeLessThanOrEqual(HISTORY_MAX_MOVES);
  });
});

const FOREVER = `* = $c000
start:  inc $d020
        jmp start
`;

/**
 * Run FOREVER with raw Machine.step() until the next step would take an interrupt, and go back
 * to `earlier` steps before that.
 */
function beforeInterrupt(earlier = 0): Uint8Array {
  start(FOREVER, 0xc000);
  const ring: Uint8Array[] = [];
  for (let i = 0; i < 20000; i++) {
    ring.push(m.snapshot());
    if (ring.length > earlier + 1) ring.shift();
    const c0 = m.cpu();
    m.step();
    if (isInterruptEntry(c0, m.cpu(), (a) => m.read(a, 1)[0]!)) {
      m.restore(ring[0]!);
      return ring[0]!;
    }
  }
  throw new Error('no interrupt within 20000 steps');
}

describe('interrupts while stepping', () => {
  it('Machine.step() does enter the KERNAL IRQ handler, and isInterruptEntry sees it', () => {
    start(FOREVER, 0xc000);
    let entered = 0;
    for (let i = 0; i < 20000 && !entered; i++) {
      const c0 = m.cpu();
      m.step();
      const c1 = m.cpu();
      const irq = isInterruptEntry(c0, c1, (a) => m.read(a, 1)[0]!);
      if (c1.pc < 0xc000 || c1.pc > 0xc005) {
        // The first step outside the program is the interrupt entry itself.
        expect(irq).toBe(true);
        // The 6502 fetches the handler address from $FFFE/$FFFF (the KERNAL's $FF48).
        const vector = m.read(0xfffe, 2);
        expect(c1.pc).toBe(vector[0]! | (vector[1]! << 8));
        expect(c1.flags & 0x04).toBe(0x04); // I set
        expect(c1.cycles - c0.cycles).toBe(7);
        entered++;
      } else {
        expect(irq).toBe(false);
      }
    }
    expect(entered).toBe(1);
  });

  it('a step never stops twice at one address when the VIC-II stalls the fetch (T-016)', () => {
    start(FOREVER, 0xc000);
    let stalls = 0;
    for (let i = 0; i < 4000; i++) {
      const c0 = m.cpu();
      m.step();
      const c1 = m.cpu();
      if (c1.pc === c0.pc && c1.cycles - c0.cycles === 1) stalls++;
    }
    expect(stalls).toBe(0); // fixed in the core by T-016, so the debugger steps with step() itself
  });

  it('step into runs an interrupt in one go and then executes the instruction', () => {
    const before = beforeInterrupt();
    const pc = m.cpu().pc;
    const dbg = new Debugger(m);
    dbg.setSource([0xc000, 0xc003]);
    const info = dbg.start('into')!;
    expect(info).toMatchObject({ stop: 'step', interrupts: 1 });
    expect(info.instructions).toBeGreaterThan(10); // the handler's, plus the one asked for
    expect(m.cpu().pc).toBe(pc === 0xc000 ? 0xc003 : 0xc000);
    const t = dbg.getTrace();
    expect(t.filter((e) => e.kind === 'irq').length).toBe(1);
    expect(t.at(-1)!.pc).toBe(pc);
    // Back restores the state before the interrupt exactly.
    expect(dbg.back()).toBe(true);
    expect(same(m.snapshot(), before)).toBe(true);
  });

  it('step into never leaves the program while interrupts come and go', () => {
    beforeInterrupt(50);
    const dbg = new Debugger(m);
    let interrupts = 0;
    let pc = m.cpu().pc;
    for (let i = 0; i < 100; i++) {
      const info = dbg.start('into')!;
      interrupts += info.interrupts;
      const next = m.cpu().pc;
      expect(next).toBe(pc === 0xc000 ? 0xc003 : 0xc000);
      pc = next;
    }
    expect(interrupts).toBeGreaterThan(0);
  });

  it('stops in an interrupt handler at a breakpoint', () => {
    beforeInterrupt();
    const dbg = new Debugger(m);
    dbg.setBreakpoints([0xff48]); // the KERNAL IRQ entry
    expect(dbg.start('into')).toMatchObject({ stop: 'breakpoint', interrupts: 1 });
    expect(m.cpu().pc).toBe(0xff48);
  });

  it('stops in an interrupt handler that has source lines', () => {
    beforeInterrupt();
    const dbg = new Debugger(m);
    dbg.setSource([0xc000, 0xc003, 0xea31]); // pretend the KERNAL handler at $EA31 is ours
    expect(dbg.start('into')).toMatchObject({ stop: 'step', interrupts: 1 });
    expect(m.cpu().pc).toBe(0xea31);
  });
});

const CALLS = `* = $c000
start:  lda #$41        ; "A"
        jsr $ffd2       ; CHROUT
        nop
        jsr wait
        nop
        rts
wait:   ldy #$40        ; about 64 * 256 * 5 = 82000 cycles
w1:     ldx #$00
w2:     dex
        bne w2
        dey
        bne w1
        rts
`;

describe('step over and run to source', () => {
  it('step over runs a KERNAL subroutine to its return', () => {
    const { dbg } = start(CALLS, 0xc002);
    const sp = m.cpu().sp;
    const info = dbg.start('over')!;
    expect(info.stop).toBe('step');
    expect(m.cpu().pc).toBe(0xc005);
    expect(m.cpu().sp).toBe(sp);
    expect(info.instructions).toBeGreaterThan(10);
    // CHROUT printed the A at the cursor (screen code 1).
    expect([...m.readRam(0x0400, 1000)].includes(1)).toBe(true);
  });

  it('step into a jsr goes to the KERNAL; run to source comes back after it', () => {
    const { dbg } = start(CALLS, 0xc002);
    dbg.start('into');
    expect(m.cpu().pc).toBe(0xffd2);
    const info = dbg.start('source')!;
    expect(info.stop).toBe('step');
    expect(m.cpu().pc).toBe(0xc005);
  });

  it('a long subroutine continues in real time and still stops after it', () => {
    const { dbg } = start(CALLS, 0xc006);
    const sp = m.cpu().sp;
    expect(dbg.start('over')).toBeNull(); // more than SYNC_BUDGET_CYCLES
    expect(dbg.status().goal).toBe('over');
    let info = null;
    for (let i = 0; i < 100 && !info; i++) info = dbg.continue(19656);
    expect(info).toMatchObject({ kind: 'over', stop: 'step' });
    expect(info!.cycles).toBeGreaterThan(SYNC_BUDGET_CYCLES);
    expect(m.cpu().pc).toBe(0xc009);
    expect(m.cpu().sp).toBe(sp);
    expect(dbg.status().goal).toBeNull();
    // And it can be undone like any step.
    expect(dbg.back()).toBe(true);
    expect(m.cpu().pc).toBe(0xc006);
  });

  it('step over stops at a breakpoint inside the subroutine', () => {
    const { dbg } = start(CALLS, 0xc006);
    dbg.setBreakpoints([0xc012]); // dey
    expect(dbg.start('over')).toMatchObject({ stop: 'breakpoint' });
    expect(m.cpu().pc).toBe(0xc012);
  });

  it('step over anything but a jsr executes just that instruction (T-061)', () => {
    // COLOUR_PROGRAM: $0812 lda #$51, $0814 sta $0400,x, $0817 inx, $0818 cpx #40, $081A bne loop.
    const { dbg } = start(COLOUR_PROGRAM, 0x0814);
    const walk: [number, number][] = [
      [0x0814, 0x0817], // sta
      [0x0817, 0x0818], // inx
      [0x0818, 0x081a], // cpx
      [0x081a, 0x0812], // bne, taken (X = 1)
      [0x0812, 0x0814], // lda
    ];
    for (const [from, to] of walk) {
      expect(m.cpu().pc).toBe(from);
      const info = dbg.start('over');
      expect(info).toMatchObject({ kind: 'over', stop: 'step' });
      // One instruction (unless an interrupt was taken on the way and ran in one go first).
      if (info!.interrupts === 0) expect(info!.instructions).toBe(1);
      expect(m.cpu().pc).toBe(to);
    }
    expect(m.cpu().x).toBe(1);
    expect(m.readRam(0x0400, 1)[0]).toBe(0x51);
    expect(dbg.status().goal).toBeNull();
    expect(dbg.back()).toBe(true);
    expect(m.cpu().pc).toBe(0x0812);
  });

  it('step over a plain instruction does not go round the loop to a breakpoint (T-061)', () => {
    const { dbg } = start(COLOUR_PROGRAM, 0x0817);
    dbg.setBreakpoints([0x0814]);
    expect(dbg.start('over')).toMatchObject({ kind: 'over', stop: 'step' });
    expect(m.cpu().pc).toBe(0x0818);
    expect(dbg.start('over')).toMatchObject({ stop: 'step' }); // cpx
    expect(dbg.start('over')).toMatchObject({ stop: 'step' }); // bne
    expect(m.cpu().pc).toBe(0x0812);
    // Like Step, it stops on the next instruction even when that has the breakpoint.
    expect(dbg.start('over')).toMatchObject({ stop: 'step' });
    expect(m.cpu().pc).toBe(0x0814);
  });

  it('step over a plain instruction runs an interrupt in one go, then the instruction (T-061)', () => {
    const before = beforeInterrupt();
    const pc = m.cpu().pc;
    const dbg = new Debugger(m);
    dbg.setSource([0xc000, 0xc003]);
    const info = dbg.start('over')!;
    expect(info).toMatchObject({ kind: 'over', stop: 'step', interrupts: 1 });
    expect(m.cpu().pc).toBe(pc === 0xc000 ? 0xc003 : 0xc000);
    expect(dbg.back()).toBe(true);
    expect(same(m.snapshot(), before)).toBe(true);
  });

  it('pausing a move records how far it got', () => {
    const { dbg } = start(CALLS, 0xc006);
    expect(dbg.start('over')).toBeNull();
    expect(dbg.abort()).toMatchObject({ kind: 'over', stop: 'pause' });
    expect(dbg.status().goal).toBeNull();
    expect(dbg.back()).toBe(true);
    expect(m.cpu().pc).toBe(0xc006);
  });
});

describe('MachineHost with the debugger', () => {
  it('keeps the history across steps and clears it when something else changes the machine', () => {
    const statuses: MachineStatus[] = [];
    const host = new MachineHost(m, (msg) => {
      if (msg.type === 'status') statuses.push(msg.status);
    });
    host.init();
    const r = assemble({ 'main.asm': FOREVER }, 'main.asm');
    host.handle({ op: 'setSource', addrs: sourceAddrs(r) });
    host.handle({ op: 'setBreakpoints', addrs: [0xc000] });
    host.handle({ op: 'launch', prg: r.prg!, plan: launchPlan(r)! });
    host.handle({ op: 'runFrames', n: 20 });
    expect(statuses.at(-1)!.stop).toBe('breakpoint');
    host.handle({ op: 'setBreakpoints', addrs: [] });
    host.handle({ op: 'stepInto' });
    host.handle({ op: 'stepOver' });
    host.handle({ op: 'step' });
    host.handle({ op: 'stepFrame' });
    expect(statuses.at(-1)!.debug.back).toBe(4);
    expect(statuses.at(-1)!.debug.lastMove?.kind).toBe('frame');
    expect(host.handle({ op: 'stepBack' })).toBe(true);
    expect(statuses.at(-1)!.debug.back).toBe(3);
    expect(statuses.at(-1)!.debug.next).toEqual(m.read(m.cpu().pc, 3));
    host.handle({ op: 'write', addr: 0xc100, bytes: new Uint8Array([1]) });
    expect(host.status().debug.back).toBe(0);
    expect(host.handle({ op: 'stepBack' })).toBe(false);
    const trace = host.handle({ op: 'trace' }) as { kind: string }[];
    expect(trace.length).toBeGreaterThan(0);
    host.handle({ op: 'boot' });
    expect((host.handle({ op: 'trace' }) as unknown[]).length).toBe(0);
  });

  it('Run from a breakpoint executes it and stops at the next execution (bad lines on)', () => {
    // The host used to step over the instruction at a breakpoint before resuming, against a stall
    // on its opcode fetch firing the breakpoint again; the core fixed that (T-016). Each Run must
    // go exactly once round the loop: X counts down by one per stop.
    const statuses: MachineStatus[] = [];
    let time = 0;
    const host = new MachineHost(
      m,
      (msg) => {
        if (msg.type === 'status') statuses.push(msg.status);
      },
      () => time,
    );
    host.init();
    const r = assemble(
      { 'main.asm': '* = $c000\n ldx #0\nloop: dex\n bne loop\n jmp *\n' },
      'main.asm',
    );
    host.handle({ op: 'setBreakpoints', addrs: [0xc002] });
    host.handle({ op: 'launch', prg: r.prg!, plan: launchPlan(r)! });
    const xs: number[] = [];
    for (let i = 0; i < 200; i++) {
      for (let t = 0; t < 100 && host.isRunning; t++) {
        time += 20;
        host.tick();
      }
      expect(statuses.at(-1)!.stop).toBe('breakpoint');
      expect(m.cpu().pc).toBe(0xc002);
      xs.push(m.cpu().x);
      host.handle({ op: 'run' });
    }
    expect(xs).toEqual(Array.from({ length: 200 }, (_, i) => (256 - i) & 0xff));
  });

  it('keyboard input ends the history', () => {
    const host = new MachineHost(m, () => {});
    host.init();
    const r = assemble({ 'main.asm': FOREVER }, 'main.asm');
    host.handle({ op: 'setSource', addrs: sourceAddrs(r) });
    host.handle({ op: 'setBreakpoints', addrs: [0xc000] });
    host.handle({ op: 'launch', prg: r.prg!, plan: launchPlan(r)! });
    host.handle({ op: 'runFrames', n: 20 });
    host.handle({ op: 'setBreakpoints', addrs: [] });
    for (const input of [
      { op: 'keyDown', key: 'A' },
      { op: 'keyUp', key: 'A' },
      { op: 'releaseKeys' },
      { op: 'typeText', text: 'A' },
    ] as const) {
      host.handle({ op: 'stepInto' });
      expect(host.status().debug.back).toBe(1);
      host.handle(input);
      expect(host.status().debug.back).toBe(0);
    }
  });

  it('a lesson program started with RUN behind the BASIC stub: Back restores it exactly', () => {
    const statuses: MachineStatus[] = [];
    const host = new MachineHost(m, (msg) => {
      if (msg.type === 'status') statuses.push(msg.status);
    });
    host.init();
    // As the Workbench launches a lesson exercise (assembleExercise: `10 SYS 2064` at $0801).
    const r = assembleProgram({ 'colour.asm': COLOUR_PROGRAM }, 'colour.asm', 0x0810);
    expect(r.ok).toBe(true);
    const plan = launchPlan(r)!;
    expect(plan.command).toBe('RUN');
    const bne = r.listing.find((l) => l.file === 'colour.asm' && l.line === 15)!;
    expect(bne.mnemonic).toBe('bne');
    expect(r.addressToLine.get(bne.address!)).toEqual({ file: 'colour.asm', line: 15 });
    host.handle({ op: 'watch', ranges: [{ addr: 0xd800, length: 41 }] });
    host.handle({ op: 'setSource', addrs: sourceAddrs(r) });
    host.handle({ op: 'setBreakpoints', addrs: [bne.address!] });
    host.handle({ op: 'launch', prg: r.prg!, plan });
    host.handle({ op: 'runFrames', n: 20 });
    expect(statuses.at(-1)!.stop).toBe('breakpoint');
    expect(m.cpu().pc).toBe(bne.address);
    // The first stop has X = 39; run on until X = 1 at the bne, then step bne, lda, sta, dex.
    for (let i = 0; i < 38; i++) {
      host.handle({ op: 'run' });
      host.handle({ op: 'runFrames', n: 1 });
    }
    expect(m.cpu().x).toBe(1);
    host.handle({ op: 'setBreakpoints', addrs: [] });
    host.handle({ op: 'stepInto' }); // bne → lda
    host.handle({ op: 'stepInto' }); // sta $d800,x
    const beforeDex = m.snapshot();
    host.handle({ op: 'stepInto' }); // sta
    host.handle({ op: 'stepInto' }); // dex
    expect(m.cpu().pc).toBe(bne.address);
    expect(m.cpu().x).toBe(0);
    expect(m.cpu().flags & Z).toBe(Z);
    // The status after the sta step highlighted $D801 as stored to.
    const afterSta = statuses.at(-2)!;
    expect(afterSta.memory[0]!.changed[1]).toBe(MEM_WRITTEN);
    expect(host.handle({ op: 'stepBack' })).toBe(true);
    expect(host.handle({ op: 'stepBack' })).toBe(true);
    expect(same(m.snapshot(), beforeDex)).toBe(true);
    // After Back nothing counts as stored to (restore clears write tracking); what Back undid
    // shows as changed without a store.
    const s = statuses.at(-1)!;
    expect(s.memory[0]!.changed.includes(MEM_WRITTEN)).toBe(false);
    expect(s.cpu.pc).not.toBe(bne.address);
  });
});

describe('Out (T-109)', () => {
  /** Lesson 4.5's Run program, launched as the Workbench does (Assemble & step). */
  function lesson45() {
    const src = readFileSync(
      new URL('../../content/module-4/4.5-plot-and-a-playfield/corners.asm', import.meta.url),
      'utf8',
    );
    const r = assembleProgram({ 'main.asm': src }, 'main.asm', 0x0810);
    expect(r.ok).toBe(true);
    const statuses: MachineStatus[] = [];
    const host = new MachineHost(m, (msg) => {
      if (msg.type === 'status') statuses.push(msg.status);
    });
    host.init();
    host.handle({ op: 'setSource', addrs: sourceAddrs(r) });
    host.handle({ op: 'setBreakpoints', addrs: [] });
    host.handle({
      op: 'launch',
      prg: r.prg!,
      plan: launchPlan(r)!,
      start: { entry: 0x0810, pause: true },
    });
    const line = (n: number) =>
      r.listing.find((l) => l.file === 'main.asm' && l.line === n)!.address!;
    const lineOf = (pc: number) =>
      r.listing.find((l) => l.file === 'main.asm' && l.address === pc && l.mnemonic)?.line;
    // Step x3 to the first jsr plot (line 7), Over it, Step to the second (line 9), Step into
    // plot, one more Step.
    for (let i = 0; i < 3; i++) host.handle({ op: 'stepInto' });
    expect(m.cpu().pc).toBe(line(7));
    host.handle({ op: 'stepOver' });
    host.handle({ op: 'stepInto' });
    expect(m.cpu().pc).toBe(line(9));
    host.handle({ op: 'stepInto' });
    host.handle({ op: 'stepInto' });
    return { host, statuses, line, lineOf };
  }

  it('finishes plot and stops on the line after the jsr, ldy #24, with SP = $F6; Back undoes it', () => {
    const { host, statuses, line, lineOf } = lesson45();
    const inside = m.cpu();
    expect(lineOf(inside.pc)).toBe(21); // lda rowlo,y, after pha
    const info = host.handle({ op: 'stepOut' }) as { kind: string; stop: string };
    expect(info).toMatchObject({ kind: 'out', stop: 'step' });
    expect(m.cpu().pc).toBe(line(10));
    expect(m.cpu().sp).toBe(0xf6);
    expect(statuses.at(-1)!.debug.lastMove?.kind).toBe('out');
    expect(host.handle({ op: 'stepBack' })).toBe(true);
    expect(m.cpu()).toMatchObject({ pc: inside.pc, sp: inside.sp });
  });

  it('stops at a breakpoint inside the subroutine', () => {
    const { host, line } = lesson45();
    host.handle({ op: 'setBreakpoints', addrs: [line(30)] }); // ldy $fd, near the end of plot
    expect(host.handle({ op: 'stepOut' })).toMatchObject({ kind: 'out', stop: 'breakpoint' });
    expect(m.cpu().pc).toBe(line(30));
    expect(host.status().debug.back).toBeGreaterThan(0); // Out kept the history
  });

  it('in the main program, runs until its last rts has returned to BASIC', () => {
    const { host } = lesson45();
    host.handle({ op: 'stepOut' }); // back in the main program, on ldy #24
    expect(host.handle({ op: 'stepOut' })).toMatchObject({ kind: 'out', stop: 'step' });
    expect(m.cpu()).toMatchObject({ pc: 0xe147, sp: 0xf8 }); // SYS's return (launch-step.test.ts)
    expect(host.status().program?.returned).toBe(true);
  });

  it('runs through interrupts and goes on in real time from a long subroutine', () => {
    const { dbg } = start(CALLS, 0xc006);
    dbg.start('into'); // into wait
    expect(m.cpu().pc).toBe(0xc00b);
    expect(dbg.start('out')).toBeNull(); // more than SYNC_BUDGET_CYCLES
    let info = null;
    for (let i = 0; i < 20 && !info; i++) info = dbg.continue(SYNC_BUDGET_CYCLES);
    expect(info).toMatchObject({ kind: 'out', stop: 'step' });
    expect(info!.interrupts).toBeGreaterThan(0); // the KERNAL's timer IRQ, every frame
    expect(m.cpu().pc).toBe(0xc009); // the nop after jsr wait
  });
});
