// Runs a lesson program on a freshly booted machine, deterministically. The procedure is described
// in docs/lesson-format.md, "How a program is run"; keep the two in step.
import { BASIC_START } from '../assembler';
import { CYCLES_PER_FRAME, type C64Key, type CpuState, type Machine } from '../emulator';
import type { SidState } from '../emulator/machine';
import { bootToReady as bootMachine, launch, type LaunchPlan } from '../runtime/launch';
import type { InputHold, RunOptions } from './spec';

/** The machine state a condition is evaluated against. */
export interface State {
  /** All 64 KB as the CPU sees them (ROM, RAM and I/O banking applied), via `Machine.read`. */
  memory: Uint8Array;
  cpu: CpuState;
  /**
   * T-085: the picture as colour numbers (`Machine.framebufferIndexed`), SCREEN_WIDTH x
   * SCREEN_HEIGHT, only with `RunHooks.picture`. The emulator draws into it as the beam goes, so
   * it is the last frame's lines below the beam and this frame's above.
   */
  picture?: Uint8Array;
  /** T-087: the SID's registers as last written and its envelopes (`Machine.sid`). */
  sid?: SidState;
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
  /**
   * T-070: input held during given frames (joysticks, keys). Applied at frame boundaries counted
   * from the start: input for frame F is set F - 1 frames after the program's first instruction,
   * after the sample for the end of frame F - 1.
   */
  input?: readonly InputHold[];
  /** T-085: give every state its `picture` (a `picture` check needs it). */
  picture?: boolean;
}

/** Frames BASIC gets to reach the program after RUN is queued; RUN of a 1-line stub needs ~1. */
const START_FRAMES = 10;

/** Programs run behind a `10 SYS <entry>` stub at $0801, so BASIC starts them with RUN. */
const RUN_PLAN: LaunchPlan = { command: 'RUN', entry: BASIC_START };

/**
 * Cold-start the machine and run until BASIC shows READY. and waits for input. Returns the
 * snapshot every check run starts from. Booting is the same as for the machine the learner
 * watches (`bootToReady` in src/runtime/launch.ts), so both start programs from the same state.
 */
export function bootToReady(machine: Machine): Uint8Array {
  machine.setBreakpoints([]);
  bootMachine(machine);
  return machine.snapshot();
}

export class ProgramRunner {
  readonly machine: Machine;
  readonly boot: Uint8Array;

  /** `boot` is a snapshot from `bootToReady`; without one the machine is booted now (~0.5 s). */
  constructor(machine: Machine, boot?: Uint8Array) {
    this.machine = machine;
    this.boot = boot ?? bootToReady(machine);
  }

  /** Load `prg`, queue RUN, and run the program as `options` say. */
  run(prg: Uint8Array, options: RunOptions, hooks: RunHooks = {}): RunRecord {
    const m = this.machine;
    m.restore(this.boot);
    // Exactly what "Assemble & run" does on the visible machine (MachineHost's launch command).
    launch(m, prg, RUN_PLAN);

    const executions = new Map<number, number>();
    for (const a of hooks.count ?? []) executions.set(a, 0);
    const state = (): State => ({
      memory: m.read(0, 0x10000),
      cpu: m.cpu(),
      ...(hooks.picture ? { picture: m.framebufferIndexed().slice() } : {}),
      sid: m.sid(),
    });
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
    const input = new ScriptedInput(m, hooks.input ?? [], options.frames);
    input.apply(0);
    let nextFrame = 1;
    let sampling = hooks.sample !== undefined;
    const elapsed = () => m.cpu().cycles - entry.cycles;
    const sampleFrame = (frame: number) => {
      if (sampling && hooks.sample!(frame, state, start)) sampling = false;
    };

    const returned = (cpu: CpuState) =>
      options.stop === 'return' && cpu.pc === returnAddr && cpu.sp === returnSp;

    // The CPU is at the opcode fetch of counted instruction `at` (a breakpoint, or a step landed
    // there): execute it with step() and count it. Two subtleties, both verified in
    // checks.test.ts ("counts executions"):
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
      const change = input.next();
      const changeAt = change === null ? Infinity : entry.cycles + change * CYCLES_PER_FRAME;
      const target = Math.min(deadline, sampling ? frameEnd : Infinity, changeAt);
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
      if (change !== null && m.cpu().cycles >= changeAt) input.apply(change);
    }
  }
}

/**
 * T-070: scripted input for one run. Holds may overlap: in each frame a joystick shows the union of
 * the directions held, and a key is down while any hold lists it. Keys go through
 * `Machine.keyDown` / `keyUp`, so a key stays down (and up) at least 2 frames, like a real tap.
 */
class ScriptedInput {
  /** Frame boundaries (frames after the start) where the input changes, ascending. */
  private readonly changes: number[];
  private index = 0;
  private joy1 = 0;
  private joy2 = 0;
  private keys = new Set<C64Key>();
  /** T-088: the holds whose `set` bytes were stored. */
  private stored = new Set<InputHold>();

  constructor(
    private readonly m: Machine,
    private readonly holds: readonly InputHold[],
    frames: number,
  ) {
    const at = new Set<number>();
    for (const h of holds) {
      at.add(h.from - 1);
      if (h.to < frames) at.add(h.to);
    }
    this.changes = [...at].sort((a, b) => a - b);
  }

  /** The next boundary at which the input changes, or null. */
  next(): number | null {
    return this.changes[this.index] ?? null;
  }

  /** Set the input for frame `boundary + 1`. */
  apply(boundary: number): void {
    while (this.index < this.changes.length && this.changes[this.index]! <= boundary) this.index++;
    if (this.holds.length === 0) return;
    const frame = boundary + 1;
    for (const h of this.holds) {
      if (!h.set || h.from > frame || this.stored.has(h)) continue;
      this.stored.add(h);
      for (const s of h.set) this.m.write(s.address, Uint8Array.of(s.value));
    }
    let joy1 = 0;
    let joy2 = 0;
    const keys = new Set<C64Key>();
    for (const h of this.holds) {
      if (frame < h.from || frame > h.to) continue;
      joy1 |= h.joy1;
      joy2 |= h.joy2;
      for (const k of h.keys) keys.add(k);
    }
    if (joy1 !== this.joy1) this.m.setJoystick(1, (this.joy1 = joy1));
    if (joy2 !== this.joy2) this.m.setJoystick(2, (this.joy2 = joy2));
    for (const k of this.keys) if (!keys.has(k)) this.m.keyUp(k);
    for (const k of keys) if (!this.keys.has(k)) this.m.keyDown(k);
    this.keys = keys;
  }
}
