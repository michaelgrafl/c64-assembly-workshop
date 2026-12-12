// The debugger's machine side: source-aware stepping, step back and an execution trace.
// Pure TS on a `Machine`, so it runs in the worker (inside MachineHost) and under Node in tests.
// docs/debugger.md explains the behaviour; ADR-0016 the design.
//
// - Moves ("into", "over", "source") execute one instruction at a time with Machine.step() and
//   check their goal after each one. That is about as fast as runFrames, and it lets every
//   instruction go into the trace. A move that has not reached its goal after SYNC_BUDGET_CYCLES
//   continues in real time from the host's tick (a subroutine that waits for a key, say).
// - Step back keeps, per move, the bytes of the machine snapshot that the move changed (a reverse
//   diff, typically about 30 bytes per instruction), plus the latest full snapshot.

import { CYCLES_PER_FRAME, type CpuState, type Machine } from '../emulator';
import { conditionHolds, type BreakCondition } from './condition';
import type { PauseReason } from './protocol';

/** The most moves Back can undo. */
export const HISTORY_MAX_MOVES = 1000;
/** And the most bytes their diffs may take together (oldest moves are dropped first). */
export const HISTORY_MAX_BYTES = 16 * 1024 * 1024;
/** Instructions kept in the execution trace. */
export const TRACE_SIZE = 256;
/** A move runs this many cycles at once (3 frames, ~20 ms of work); then it goes real time. */
export const SYNC_BUDGET_CYCLES = 3 * CYCLES_PER_FRAME;

/**
 * - `into`: one instruction of the program. An interrupt taken on the way runs to its end in one
 *   go, unless it reaches a breakpoint or a line of the learner's source.
 * - `over`: like `into`, but a `jsr` runs until the subroutine has returned.
 * - `source`: run until the CPU reaches an instruction that has a source line.
 * - `return`: run until the program's last `rts` (the one that pops the return address of BASIC's
 *   SYS) is the next instruction, or the program has returned some other way (T-041).
 * - `out`: run until an `rts` or `rti` has returned with SP above its value at the start of the
 *   move: the current subroutine (or interrupt) has finished (T-109).
 * - `step`: Machine.step() as is (protocol `step`); `frame`: protocol `stepFrame`.
 */
export type MoveKind = 'into' | 'over' | 'source' | 'return' | 'out' | 'step' | 'frame';

export interface MoveInfo {
  kind: MoveKind;
  stop: PauseReason;
  /** CPU cycles the move took, including cycles stolen by the VIC-II (from CpuState.cycles). */
  cycles: number;
  instructions: number;
  /** Interrupts the CPU took during the move. */
  interrupts: number;
}

export interface TraceEntry {
  /** Increases by one per entry. */
  seq: number;
  /**
   * `insn`: the instruction at `pc` executed. `irq`: the CPU took an interrupt before the
   * instruction at `pc` (registers show the handler's start). `gap`: the machine ran `cycles`
   * cycles without being traced (Run, Step frame).
   */
  kind: 'insn' | 'irq' | 'gap';
  pc: number;
  /** The 3 bytes at `pc` when it executed (the instruction is 1–3 of them). */
  bytes: [number, number, number];
  /** Registers after it. */
  a: number;
  x: number;
  y: number;
  sp: number;
  flags: number;
  /** Cycles it took, including any stolen by the VIC-II. */
  cycles: number;
}

/** Debugger state carried by every status message (read in the same instant as the CPU). */
export interface DebugStatus {
  /** The 3 bytes at the PC: the instruction that executes next. */
  next: Uint8Array;
  /** How many moves Back can undo now. */
  back: number;
  /** The move still running in real time towards its goal, if any. */
  goal: MoveKind | null;
  /** Changes whenever the trace changes; fetch it with the `trace` command. */
  traceVersion: number;
  /** The move that led to the current state, if it was one. */
  lastMove: MoveInfo | null;
}

// ---------------------------------------------------------------------------------------------
// Reverse diffs of snapshots

export interface Diff {
  /** Runs [offset, offset + length) where the snapshots differ, with the older bytes. */
  offsets: Uint32Array;
  lengths: Uint32Array;
  data: Uint8Array;
}

/** Equal bytes shorter than this between two runs are absorbed into one run. */
const MERGE_GAP = 8;

/** The runs of `older` that differ from `newer`; applyDiff(newer, d) turns newer into older. */
export function reverseDiff(older: Uint8Array, newer: Uint8Array): Diff {
  if (older.length !== newer.length) throw new Error('snapshots differ in size');
  const offsets: number[] = [];
  const lengths: number[] = [];
  const n = older.length;
  let i = 0;
  for (;;) {
    i = nextDifference(older, newer, i);
    if (i >= n) break;
    const start = i;
    let end = i + 1; // exclusive end of the last differing byte
    let j = end;
    while (j < n && j - end < MERGE_GAP) {
      if (older[j] !== newer[j]) end = j + 1;
      j++;
    }
    offsets.push(start);
    lengths.push(end - start);
    i = end;
  }
  const total = lengths.reduce((a, b) => a + b, 0);
  const data = new Uint8Array(total);
  let p = 0;
  for (let k = 0; k < offsets.length; k++) {
    data.set(older.subarray(offsets[k]!, offsets[k]! + lengths[k]!), p);
    p += lengths[k]!;
  }
  return { offsets: Uint32Array.from(offsets), lengths: Uint32Array.from(lengths), data };
}

export function applyDiff(target: Uint8Array, d: Diff): void {
  let p = 0;
  for (let k = 0; k < d.offsets.length; k++) {
    const len = d.lengths[k]!;
    target.set(d.data.subarray(p, p + len), d.offsets[k]!);
    p += len;
  }
}

export const diffSize = (d: Diff) => d.data.length + 8 * d.offsets.length + 64;

/** 32-bit view of a whole buffer, when it is aligned and a multiple of 4 long. */
function words(a: Uint8Array): Uint32Array | null {
  return a.byteOffset % 4 === 0 && a.length % 4 === 0
    ? new Uint32Array(a.buffer, a.byteOffset, a.length / 4)
    : null;
}

/** First index >= i where a and b differ, or n. Compares 4 bytes at a time where it can. */
function nextDifference(a: Uint8Array, b: Uint8Array, i: number): number {
  const n = a.length;
  const wa = words(a);
  const wb = words(b);
  if (wa && wb) {
    while (i < n && i % 4 !== 0) {
      if (a[i] !== b[i]) return i;
      i++;
    }
    let w = i / 4;
    while (w < wa.length && wa[w] === wb[w]) w++;
    i = w * 4;
  }
  while (i < n && a[i] === b[i]) i++;
  return i;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && nextDifference(a, b, 0) === a.length;
}

// ---------------------------------------------------------------------------------------------
// Interrupts

/**
 * Did the step from `before` to `after` take an interrupt (IRQ or NMI) instead of executing an
 * instruction? On the 6502 the interrupt sequence pushes the address of the instruction it
 * interrupted (unchanged, unlike JSR's return address - 1 and BRK's + 2) and P: three bytes.
 * `stack(addr)` reads the stack page. Verified against the emulator in debug.test.ts.
 */
export function isInterruptEntry(
  before: Pick<CpuState, 'pc' | 'sp'>,
  after: Pick<CpuState, 'sp'>,
  stack: (addr: number) => number,
): boolean {
  if (after.sp !== ((before.sp - 3) & 0xff)) return false;
  const lo = stack(0x100 + ((after.sp + 2) & 0xff));
  const hi = stack(0x100 + ((after.sp + 3) & 0xff));
  return (lo | (hi << 8)) === before.pc;
}

/** The return address and stack pointer after the program's final `rts` (host.ts). */
export interface ProgramReturn {
  pc: number;
  sp: number;
}

/**
 * Is the CPU about to execute the program's final `rts`, or past it? SYS pushes its return
 * address - 1 and the program's first instruction runs with SP two below `exit.sp`; the `rts`
 * that pops that address is the one executed with SP = exit.sp - 2. (An interrupt or a jsr pushes
 * more, so an `rts` inside them runs with a lower SP.) Also true once the CPU is at the return
 * address with SP = exit.sp: the program returned by some other route.
 */
export function atExit(
  cpu: Pick<CpuState, 'pc' | 'sp'>,
  exit: ProgramReturn,
  read: (addr: number) => number,
): boolean {
  if (cpu.pc === exit.pc && cpu.sp === exit.sp) return true;
  return cpu.sp === ((exit.sp - 2) & 0xff) && read(cpu.pc) === 0x60;
}

// ---------------------------------------------------------------------------------------------

interface Goal {
  kind: 'into' | 'over' | 'source' | 'return' | 'out';
  /** `return`: where the program's final rts goes. */
  exit: ProgramReturn | null;
  /** `out`: SP at the start; an rts or rti that leaves SP above it ends the move. */
  outSp: number | null;
  /** Stop when PC and SP are back to these: after a jsr (over) or an interrupt (into). */
  ret: { pc: number; sp: number } | null;
  /**
   * The move is one instruction: `into`, and `over` on anything but a `jsr` (T-061). An interrupt
   * taken on the way runs in one go first.
   */
  single: boolean;
  /** `ret` was set by an interrupt during a single move: once back, execute the instruction. */
  afterIrq: boolean;
}

interface Pending {
  goal: Goal;
  /** Snapshot before the move; null if the history was cleared while it ran. */
  before: Uint8Array | null;
  traceSeq: number;
  startCycles: number;
  instructions: number;
  interrupts: number;
}

interface HistoryEntry {
  diff: Diff;
  size: number;
  /** Trace entries after this seq were made by the move. */
  traceSeq: number;
  info: MoveInfo;
}

export class Debugger {
  private readonly m: Machine;
  private breakpoints = new Set<number>();
  private when: BreakCondition | null = null;
  private source = new Set<number>();
  private pending: Pending | null = null;
  /** Called with the CPU state after every instruction (or interrupt entry) the debugger steps. */
  onStep: ((cpu: CpuState) => void) | null = null;

  private history: HistoryEntry[] = [];
  private historyBytes = 0;
  /** The machine's snapshot right after the newest history entry. */
  private latest: Uint8Array | null = null;
  private lastMove: MoveInfo | null = null;

  private trace: TraceEntry[] = [];
  private seq = 0;
  private traceVersion = 0;
  /** CPU cycle count when the trace was last extended; a different count means a gap. */
  private traceCycles: number | null = null;

  constructor(machine: Machine) {
    this.m = machine;
  }

  /**
   * The learner's breakpoints (the Machine's own breakpoints are not used while a move runs).
   * With `when`, a breakpoint stops a move only when the condition holds (ADR-0017).
   */
  setBreakpoints(addrs: readonly number[], when: BreakCondition | null = null): void {
    this.breakpoints = new Set(addrs.map((a) => a & 0xffff));
    this.when = when;
  }

  /** Addresses of the instructions that have a source line (from the assembler's listing). */
  setSource(addrs: readonly number[]): void {
    this.source = new Set(addrs.map((a) => a & 0xffff));
  }

  /** Is `addr` the address of an instruction that has a source line? */
  hasSource(addr: number): boolean {
    return this.source.has(addr & 0xffff);
  }

  get goalActive(): boolean {
    return this.pending !== null;
  }

  /** Something other than a move changed the machine: Back can no longer undo past it. */
  clearHistory(): void {
    this.history = [];
    this.historyBytes = 0;
    this.latest = null;
    this.lastMove = null;
    if (this.pending) this.pending.before = null;
  }

  /** A new program or a reset: forget the trace and any move in progress. */
  clearAll(): void {
    this.pending = null;
    this.clearHistory();
    this.trace = [];
    this.traceCycles = null;
    this.traceVersion++;
  }

  status(): DebugStatus {
    return {
      next: this.m.read(this.m.cpu().pc, 3),
      back: this.history.length,
      goal: this.pending ? this.pending.goal.kind : null,
      traceVersion: this.traceVersion,
      lastMove: this.lastMove,
    };
  }

  getTrace(): TraceEntry[] {
    return this.trace.slice();
  }

  /**
   * Start a move. Runs up to `budget` cycles now; returns what it did, or null if it has not
   * reached its goal yet and must be continued with `continue` (from the host's real-time tick).
   */
  start(
    kind: Goal['kind'],
    budget = SYNC_BUDGET_CYCLES,
    exit: ProgramReturn | null = null,
  ): MoveInfo | null {
    const m = this.m;
    const cpu = m.cpu();
    if (kind === 'return' && !exit) throw new Error('a return move needs the return address');
    this.noteGap(cpu.cycles);
    const goal: Goal = {
      kind,
      exit,
      outSp: kind === 'out' ? cpu.sp : null,
      ret: null,
      single: kind === 'into',
      afterIrq: false,
    };
    if (kind === 'over') {
      // Over a jsr: run until it has returned. Over anything else: just like Step.
      if (m.read(cpu.pc, 1)[0] === 0x20) goal.ret = { pc: (cpu.pc + 3) & 0xffff, sp: cpu.sp };
      else goal.single = true;
    }
    this.pending = {
      goal,
      before: m.snapshot(),
      traceSeq: this.seq,
      startCycles: cpu.cycles,
      instructions: 0,
      interrupts: 0,
    };
    return this.continue(budget);
  }

  /** Continue the move in progress for up to `budget` cycles. */
  continue(budget: number): MoveInfo | null {
    const p = this.pending;
    if (!p) return null;
    const r = this.advance(p, budget);
    if (r === 'budget') return null;
    return this.finish(r === 'goal' ? 'step' : r);
  }

  /** Stop the move in progress where it is (the learner pressed Pause). */
  abort(reason: PauseReason = 'pause'): MoveInfo | null {
    return this.pending ? this.finish(reason) : null;
  }

  /** Record a move done by the host itself (`step`, `stepFrame`): it can be undone and traced. */
  record(kind: 'step' | 'frame', run: () => PauseReason): PauseReason {
    const m = this.m;
    const c0 = m.cpu();
    this.noteGap(c0.cycles);
    const before = m.snapshot();
    const traceSeq = this.seq;
    const bytes = m.read(c0.pc, 3);
    const stop = run();
    const c1 = m.cpu();
    let interrupts = 0;
    if (kind === 'step') {
      const irq = isInterruptEntry(c0, c1, (a) => m.read(a, 1)[0]!);
      interrupts = irq ? 1 : 0;
      this.pushTrace(irq ? 'irq' : 'insn', c0.pc, bytes, c1, c1.cycles - c0.cycles);
      this.onStep?.(c1);
    } else {
      this.pushTrace('gap', c0.pc, bytes, c1, c1.cycles - c0.cycles);
    }
    const info: MoveInfo = {
      kind,
      stop,
      cycles: c1.cycles - c0.cycles,
      instructions: kind === 'step' && !interrupts ? 1 : 0,
      interrupts,
    };
    this.remember(before, traceSeq, info);
    return stop;
  }

  /** Undo the newest move: restore the machine exactly as it was before it. */
  back(): boolean {
    const m = this.m;
    const entry = this.history.at(-1);
    if (!entry || !this.latest) return false;
    // Guard: the machine must still be in the state the newest move left it in.
    if (!sameBytes(m.snapshot(), this.latest)) {
      this.clearHistory();
      return false;
    }
    this.history.pop();
    this.historyBytes -= entry.size;
    applyDiff(this.latest, entry.diff);
    m.restore(this.latest);
    this.lastMove = this.history.at(-1)?.info ?? null;
    if (this.history.length === 0) this.latest = null;
    const before = this.trace.length;
    this.trace = this.trace.filter((e) => e.seq <= entry.traceSeq);
    if (this.trace.length !== before) this.traceVersion++;
    this.traceCycles = m.cpu().cycles;
    return true;
  }

  // -------------------------------------------------------------------------------------------

  private advance(p: Pending, budget: number): 'goal' | 'breakpoint' | 'jam' | 'budget' {
    const m = this.m;
    const g = p.goal;
    let c0 = m.cpu();
    const start = c0.cycles;
    const stack = (a: number) => m.read(a, 1)[0]!;
    while (c0.cycles - start < budget) {
      const bytes = m.read(c0.pc, 3);
      const r = m.step();
      const c1 = m.cpu();
      const irq = r !== 'jam' && isInterruptEntry(c0, c1, stack);
      this.pushTrace(irq ? 'irq' : 'insn', c0.pc, bytes, c1, c1.cycles - c0.cycles);
      if (r === 'jam') return 'jam';
      this.onStep?.(c1);
      if (irq) {
        p.interrupts++;
        if (g.single && !g.ret) {
          // Run the interrupt handler in one go and come back here (unless a breakpoint or a
          // source line in the handler stops it first, below).
          g.ret = { pc: c0.pc, sp: c0.sp };
          g.afterIrq = true;
        }
      } else {
        p.instructions++;
      }
      if (g.ret && c1.pc === g.ret.pc && c1.sp === g.ret.sp) {
        if (!g.afterIrq) return 'goal';
        // Back from the interrupt: now execute the instruction the learner asked for.
        g.ret = null;
        g.afterIrq = false;
        c0 = c1;
        continue;
      }
      if (g.single && !g.ret) return 'goal';
      if (this.breakpoints.has(c1.pc) && conditionHolds(this.when, c1)) return 'breakpoint';
      if ((g.kind === 'source' || g.afterIrq) && this.source.has(c1.pc)) return 'goal';
      if (g.exit && atExit(c1, g.exit, (a) => m.read(a, 1)[0]!)) return 'goal';
      if (g.outSp !== null && !irq && (bytes[0] === 0x60 || bytes[0] === 0x40) && c1.sp > g.outSp) {
        return 'goal';
      }
      c0 = c1;
    }
    return 'budget';
  }

  private finish(stop: PauseReason): MoveInfo {
    const p = this.pending!;
    this.pending = null;
    const info: MoveInfo = {
      kind: p.goal.kind,
      stop,
      cycles: this.m.cpu().cycles - p.startCycles,
      instructions: p.instructions,
      interrupts: p.interrupts,
    };
    if (p.before) this.remember(p.before, p.traceSeq, info);
    else this.lastMove = info;
    return info;
  }

  private remember(before: Uint8Array, traceSeq: number, info: MoveInfo): void {
    const after = this.m.snapshot();
    // A move that starts somewhere else than where the last one ended starts a new history.
    if (this.latest && !sameBytes(before, this.latest)) this.clearHistory();
    const diff = reverseDiff(before, after);
    const size = diffSize(diff);
    this.history.push({ diff, size, traceSeq, info });
    this.historyBytes += size;
    while (
      this.history.length > HISTORY_MAX_MOVES ||
      (this.historyBytes > HISTORY_MAX_BYTES && this.history.length > 1)
    ) {
      this.historyBytes -= this.history.shift()!.size;
    }
    this.latest = after;
    this.lastMove = info;
  }

  private noteGap(cycles: number): void {
    if (this.traceCycles !== null && cycles !== this.traceCycles) {
      const c = this.m.cpu();
      const delta = cycles - this.traceCycles;
      this.pushTrace('gap', c.pc, this.m.read(c.pc, 3), c, delta > 0 ? delta : 0);
    }
  }

  private pushTrace(
    kind: TraceEntry['kind'],
    pc: number,
    bytes: Uint8Array,
    after: CpuState,
    cycles: number,
  ): void {
    this.trace.push({
      seq: ++this.seq,
      kind,
      pc,
      bytes: [bytes[0]!, bytes[1]!, bytes[2]!],
      a: after.a,
      x: after.x,
      y: after.y,
      sp: after.sp,
      flags: after.flags,
      cycles,
    });
    if (this.trace.length > TRACE_SIZE) this.trace.shift();
    this.traceVersion++;
    this.traceCycles = after.cycles;
  }
}
