// Runs a lesson program on a freshly booted machine, deterministically. The procedure is described
// in docs/lesson-format.md, "How a program is run"; keep the two in step.
import { CYCLES_PER_FRAME, type CpuState, type Machine } from '../emulator';
import type { RunOptions } from './spec';

/** The machine state a condition is evaluated against. */
export interface State {
  /** All 64 KB as the CPU sees them (ROM, RAM and I/O banking applied), via `Machine.read`. */
  memory: Uint8Array;
  cpu: CpuState;
}

export type Outcome =
  /** The program's RTS returned to BASIC's SYS command. */
  | 'returned'
  /** stop: 'return', and the program was still running when its frames ran out. */
  | 'timeout'
  /** stop: 'frames', and all frames ran. */
  | 'finished'
  /** The CPU hit a JAM opcode and halted. */
  | 'jam'
  /** BASIC never reached the entry address (e.g. nothing was loaded there). */
  | 'not-started';

export interface RunRecord {
  outcome: Outcome;
  /** Memory when the CPU first reached the entry address, before the program's first instruction. */
  start: Uint8Array | null;
  /** State when the run ended. */
  end: State;
  /** CPU cycles from the first instruction to the end (including VIC-II steals and interrupts). */
  cycles: number;
  /** How often the instructions at `RunHooks.count` addresses ran. */
  executions: Map<number, number>;
}

export interface RunHooks {
  /** Count executions of the instructions at these addresses (prediction "how often does … run"). */
  count?: readonly number[];
  /**
   * Called at the end of each whole frame after the program started (frame = 1, 2, …) and once more
   * at the end of the run with the fractional frame. Return true to stop sampling.
   */
  sample?: (frame: number, state: () => State, start: Uint8Array) => boolean;
}

/** Frames BASIC gets to reach the program after RUN is queued; RUN of a 1-line stub needs ~1. */
const START_FRAMES = 10;
/** Frames booted before giving up on seeing READY. (READY. appears after about 109 frames.) */
const BOOT_FRAMES = 300;
/** Frames run after READY. so BASIC is waiting for input in its main loop. */
const SETTLE_FRAMES = 5;

// KERNAL keyboard buffer: KEYD at 631-640 ($0277-$0280) and its length NDX at 198 ($C6)
// ("Mapping the Commodore 64", S. Leemon, 1984). BASIC's input loop reads from it as if typed.
const KEYD = 0x0277;
const NDX = 0x00c6;
const RUN_KEYS = new Uint8Array([0x52, 0x55, 0x4e, 0x0d]); // PETSCII "RUN" + RETURN

/** Screen codes of "READY." (screen code table, https://sta.c64.org/cbm64scr.html). */
const READY = [18, 5, 1, 4, 25, 46];

/**
 * Cold-start the machine and run until BASIC shows READY. and waits for input. Returns the
 * snapshot every check run starts from.
 */
export function bootToReady(machine: Machine): Uint8Array {
  machine.reset();
  machine.setBreakpoints([]);
  for (let f = 0; f < BOOT_FRAMES; f++) {
    machine.runFrames(1);
    const screen = machine.readRam(0x0400, 1000);
    for (let row = 0; row < 25; row++) {
      if (READY.every((c, i) => screen[row * 40 + i] === c)) {
        machine.runFrames(SETTLE_FRAMES);
        return machine.snapshot();
      }
    }
  }
  throw new Error(`BASIC did not print READY. within ${BOOT_FRAMES} frames`);
}

export class ProgramRunner {
  readonly machine: Machine;
  readonly boot: Uint8Array;

  /** `boot` is a snapshot from `bootToReady`; without one the machine is booted now (~0.5 s). */
  constructor(machine: Machine, boot?: Uint8Array) {
    this.machine = machine;
    this.boot = boot ?? bootToReady(machine);
  }

  /** Load `prg`, type RUN, and run the program as `options` say. */
  run(prg: Uint8Array, options: RunOptions, hooks: RunHooks = {}): RunRecord {
    const m = this.machine;
    m.restore(this.boot);
    m.loadPrg(prg);
    m.write(KEYD, RUN_KEYS);
    m.write(NDX, new Uint8Array([RUN_KEYS.length]));

    const executions = new Map<number, number>();
    for (const a of hooks.count ?? []) executions.set(a, 0);
    const state = (): State => ({ memory: m.read(0, 0x10000), cpu: m.cpu() });
    const finish = (outcome: Outcome, start: Uint8Array | null, cycles: number): RunRecord => {
      m.setBreakpoints([]);
      return { outcome, start, end: state(), cycles, executions };
    };

    // 1. Run until the CPU is about to execute the first instruction at the entry address.
    m.setBreakpoints([options.entry]);
    const startLimit = m.cpu().cycles + START_FRAMES * CYCLES_PER_FRAME;
    let reason = m.runCycles(START_FRAMES * CYCLES_PER_FRAME);
    while (reason === 'breakpoint' && m.cpu().pc !== options.entry && m.cpu().cycles < startLimit) {
      reason = m.runCycles(startLimit - m.cpu().cycles);
    }
    if (reason !== 'breakpoint') return finish(reason === 'jam' ? 'jam' : 'not-started', null, 0);

    // 2. Remember where it started: memory, cycle count, and SYS's return address on the stack.
    const entry = m.cpu();
    const start = m.read(0, 0x10000);
    const stack = m.read(0x0100, 0x100);
    const returnAddr =
      ((stack[(entry.sp + 1) & 0xff]! | (stack[(entry.sp + 2) & 0xff]! << 8)) + 1) & 0xffff;
    const returnSp = (entry.sp + 2) & 0xff;
    const counted = new Set(hooks.count ?? []);
    const breakpoints = [...counted];
    if (options.stop === 'return') breakpoints.push(returnAddr);
    m.setBreakpoints(breakpoints);

    const deadline = entry.cycles + options.frames * CYCLES_PER_FRAME;
    let nextFrame = 1;
    let sampling = hooks.sample !== undefined;
    const elapsed = () => m.cpu().cycles - entry.cycles;
    const sampleFrame = (frame: number) => {
      if (sampling && hooks.sample!(frame, state, start)) sampling = false;
    };

    const returned = (cpu: CpuState) =>
      options.stop === 'return' && cpu.pc === returnAddr && cpu.sp === returnSp;

    // The CPU is at the opcode fetch of counted instruction `at` (a breakpoint, or a step landed
    // there): execute it with step() and count it. Three subtleties, all verified in
    // checks.test.ts ("counts executions"):
    // - When the VIC-II halts the CPU during an opcode fetch (bad lines), the emulator repeats
    //   the fetch cycle and reports it again as a fetch of the same address (see T-016). A step
    //   that advanced one cycle and is still at `at` has not executed anything yet.
    // - If an interrupt is taken instead, the step runs the interrupt entry and pushes `at` as the
    //   return address; the instruction runs (and is caught again) after RTI.
    // - A step ends on the next opcode fetch, where no breakpoint fires: if that instruction is
    //   counted too, handle it here.
    const execute = (first: number): 'jam' | null => {
      let at: number | null = first;
      while (at !== null) {
        const before = m.cpu();
        if (m.step() === 'jam') return 'jam';
        const after = m.cpu();
        if (after.cycles - before.cycles <= 1 && after.pc === at) continue;
        const pushed = m.read(0x0100 + ((after.sp + 2) & 0xff), 2);
        const interrupted =
          ((before.sp - after.sp) & 0xff) === 3 && (pushed[0]! | (pushed[1]! << 8)) === at;
        if (!interrupted) executions.set(at, executions.get(at)! + 1);
        at = counted.has(after.pc) && !returned(after) ? after.pc : null;
      }
      return null;
    };

    if (counted.has(options.entry) && execute(options.entry) === 'jam') {
      return finish('jam', start, elapsed());
    }
    for (;;) {
      if (returned(m.cpu())) {
        sampleFrame(elapsed() / CYCLES_PER_FRAME);
        return finish('returned', start, elapsed());
      }
      const now = m.cpu().cycles;
      if (now >= deadline) {
        sampleFrame(options.frames);
        return finish(options.stop === 'return' ? 'timeout' : 'finished', start, elapsed());
      }
      const frameEnd = entry.cycles + nextFrame * CYCLES_PER_FRAME;
      const target = sampling ? Math.min(deadline, frameEnd) : deadline;
      reason = m.runCycles(target - now);
      if (reason === 'jam') return finish('jam', start, elapsed());
      if (reason === 'breakpoint') {
        const pc = m.cpu().pc;
        if (counted.has(pc) && execute(pc) === 'jam') return finish('jam', start, elapsed());
        continue;
      }
      if (sampling && m.cpu().cycles >= frameEnd && frameEnd < deadline) {
        sampleFrame(nextFrame);
        nextFrame++;
      }
    }
  }
}
