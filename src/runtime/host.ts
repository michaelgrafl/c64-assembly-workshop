// MachineHost: owns one Machine, executes protocol commands on it and paces it in real time.
// Pure TS with no worker globals, so it runs under Node in tests; serve.ts wires it to a port.

import { CPU_HZ, CYCLES_PER_FRAME, SID_LOG_SIZE, type CpuState, type Machine } from '../emulator';
import { conditionHolds, type BreakCondition } from './condition';
import { Debugger, type MoveInfo, type ProgramReturn } from './debug';
import { bootToReady, launch } from './launch';
import {
  MEM_CHANGED,
  MEM_WRITTEN,
  type Command,
  type HostMessage,
  type MachineStatus,
  type MemoryRange,
  type PauseReason,
  type ProgramHook,
  type ProgramState,
} from './protocol';

/** PAL frames per second: 985248 / 19656 ≈ 50.12. */
export const PAL_FPS = CPU_HZ / CYCLES_PER_FRAME;
/** If the host falls behind (slow device, tab in background), it drops time beyond this. */
const MAX_FRAMES_PER_TICK = 8;

/**
 * Commands after which Back can still undo the earlier moves; any other one clears the history.
 * Keyboard input (`typeText`, `keyDown`, `keyUp`, `releaseKeys`) is deliberately not here: held
 * keys and waiting key events are machine state (in snapshots), so after input Back could not
 * restore the moves exactly. (The screen sends `releaseKeys` on blur only if it sent keys.)
 */
const KEEPS_HISTORY = new Set<Command['op']>([
  'pause',
  'step',
  'stepFrame',
  'setSpeed',
  'cpu',
  'read',
  'readRam',
  'readColorRam',
  'readVic',
  'snapshot',
  'setBreakpoints',
  'watch',
  'setAudio',
  'refresh',
  'setSource',
  'stepInto',
  'stepOver',
  'runToSource',
  'runToReturn',
  'stepOut',
  'stepBack',
  'trace',
  'recordFrames',
  'lastFrame',
  'currentFrame',
  'recordSid',
  'sid',
]);
/** Commands that start the machine afresh: the trace goes too. */
const CLEARS_TRACE = new Set<Command['op']>(['boot', 'reset', 'launch', 'restore']);
/**
 * Frames a launch with `start.pause` runs at once to reach the program's first instruction. BASIC
 * takes the command from the keyboard buffer within a frame or two (measured in host.test.ts);
 * if it takes longer, the machine runs on and stops there in real time.
 */
const LAUNCH_SYNC_FRAMES = 10;

/**
 * The vectors through which an interrupt reaches code (T-060), read as the CPU sees them. The
 * KERNAL's handlers jump through the RAM vectors CINV ($0314, IRQ) and NMINV ($0318, NMI); the
 * CPU itself through $FFFE (IRQ) and $FFFA (NMI), which are the KERNAL ROM's own unless a program
 * banks RAM in there. ("Mapping the Commodore 64", S. Leemon, locations 788-793 and 65530-65535;
 * the defaults and the KERNAL's jump through $0314 are checked in irq-hook.test.ts.)
 * The BRK vector ($0316) is left out: nothing executes a brk after the program returned.
 */
export const HOOK_VECTORS = [0x0314, 0x0318, 0xfffe, 0xfffa] as const;

/** The program the last launch started, followed so the UI knows whether it is still running. */
interface Program {
  entry: number;
  /** Stop when the CPU first reaches `entry`. */
  pause: boolean;
  /** Where its final rts returns to (read from the stack at `entry`); null until it got there. */
  exit: ProgramReturn | null;
  /** SP at the first instruction. */
  sp: number | null;
  /** CPU cycle count when it returned (Back to before that makes it unfinished again), or null. */
  returnedAt: number | null;
}

export type Emit = (message: HostMessage, transfer?: Transferable[]) => void;

export class MachineHost {
  private running = false;
  private stop: PauseReason | null = 'pause';
  private speed = 1;
  private audio = false;
  private frames = 0;
  private lastTime = 0;
  private carry = 0;
  private fpsWindow = { start: 0, frames: 0, fps: 0 };
  private ranges: MemoryRange[] = [];
  private baseCpu: CpuState;
  private baseMemory: Uint8Array;
  private bootSnapshot: Uint8Array | null = null;
  /** The program the last launch with `start` started (T-041). */
  private program: Program | null = null;
  /** The learner's breakpoints; the Machine also gets the program's entry and exit (syncBreakpoints). */
  private userBreakpoints: number[] = [];
  /** They stop only when this holds (T-040, ADR-0017); null: always. */
  private when: BreakCondition | null = null;
  private readonly machine: Machine;
  /** Debugger moves, step back and the trace (debug.ts). */
  private readonly dbg: Debugger;
  private readonly emit: Emit;
  private readonly now: () => number;

  constructor(machine: Machine, emit: Emit, now: () => number = () => performance.now()) {
    this.machine = machine;
    this.dbg = new Debugger(machine);
    this.dbg.onStep = (cpu) => void this.follow(cpu);
    this.emit = emit;
    this.now = now;
    this.baseCpu = machine.cpu();
    this.baseMemory = machine.read(0, 0x10000);
  }

  get isRunning(): boolean {
    return this.running;
  }

  /** Boot to READY., keep that state as the boot snapshot, and start running. */
  init(): { bootFrames: number } {
    const bootFrames = bootToReady(this.machine);
    this.bootSnapshot = this.machine.snapshot();
    this.frames = 0;
    this.start();
    return { bootFrames };
  }

  /** Execute one command. Throws on bad arguments; serve.ts turns that into an error result. */
  handle(cmd: Exclude<Command, { op: 'init' }>): unknown {
    const m = this.machine;
    if (CLEARS_TRACE.has(cmd.op)) this.dbg.clearAll();
    else if (!KEEPS_HISTORY.has(cmd.op)) this.dbg.clearHistory();
    if (cmd.op === 'boot' || cmd.op === 'reset' || cmd.op === 'restore') this.setProgram(null);
    switch (cmd.op) {
      case 'boot':
        this.halt('pause');
        m.restore(this.requireBoot());
        this.frames = 0;
        this.rebase();
        return this.publish();
      case 'reset':
        this.halt('pause');
        m.reset();
        this.frames = 0;
        return this.start();
      case 'launch': {
        this.halt('pause');
        m.restore(this.requireBoot());
        this.frames = 0;
        const range = launch(m, cmd.prg, cmd.plan);
        this.setProgram(cmd.start ?? null);
        if (cmd.start?.pause) {
          // Usually BASIC gets to the program at once: pause there without ever showing "running".
          this.rebase();
          for (let i = 0; i < LAUNCH_SYNC_FRAMES; i++) {
            const r = this.runFrame();
            this.frames++;
            if (r === 'limit') continue;
            this.stop = r;
            this.publish();
            return { ...range, paused: r === 'entry' };
          }
        }
        this.start();
        return { ...range, paused: false };
      }
      case 'loadPrg': {
        const range = m.loadPrg(cmd.prg);
        this.publish();
        return range;
      }
      case 'run':
        this.halt('pause'); // ends a debugger move that is running towards its goal
        return this.start();
      case 'pause':
        this.halt('pause');
        return this.publish();
      case 'step': {
        this.halt('pause');
        this.rebase();
        const r = this.dbg.record('step', () => m.step());
        this.stop = r;
        this.publish();
        return r;
      }
      case 'stepFrame': {
        this.halt('pause');
        this.rebase();
        this.stop = this.dbg.record('frame', () => {
          const r = this.finish(this.runFrame());
          return r === 'limit' ? 'pause' : r;
        });
        this.frames++;
        this.publish();
        return this.stop;
      }
      case 'runFrames': {
        this.halt('pause');
        const t0 = this.now();
        let stop: PauseReason = 'limit';
        for (let i = 0; i < cmd.n && stop === 'limit'; i++) {
          stop = this.runFrame();
          this.frames++;
        }
        stop = this.finish(stop);
        const ms = this.now() - t0;
        this.stop = stop === 'limit' ? 'pause' : stop;
        this.publish();
        // Protocol: a Machine stop reason (a pause at a program's entry is a breakpoint there).
        return { stop: stop === 'entry' || stop === 'pause' ? 'breakpoint' : stop, ms };
      }
      case 'setSpeed':
        if (!(cmd.speed > 0 && cmd.speed <= 16)) throw new Error(`bad speed ${cmd.speed}`);
        this.speed = cmd.speed;
        this.carry = 0;
        return this.publishStatus();
      case 'cpu':
        return m.cpu();
      case 'read':
        return m.read(cmd.addr, cmd.length);
      case 'readRam':
        return m.readRam(cmd.addr, cmd.length);
      case 'readColorRam':
        return m.readColorRam();
      case 'readVic':
        return m.readVic(cmd.addr, cmd.length);
      case 'write':
        m.write(cmd.addr, cmd.bytes);
        return this.publish();
      case 'snapshot':
        return m.snapshot();
      case 'restore':
        this.halt('pause');
        m.restore(cmd.snapshot);
        this.rebase();
        return this.publish();
      case 'setBreakpoints':
        this.userBreakpoints = cmd.addrs.map((a) => a & 0xffff);
        this.when = cmd.when ?? null;
        this.syncBreakpoints();
        this.dbg.setBreakpoints(cmd.addrs, this.when);
        return undefined;
      case 'typeText':
        m.typeText(cmd.text);
        return undefined;
      case 'keyDown':
        m.keyDown(cmd.key);
        return undefined;
      case 'keyUp':
        m.keyUp(cmd.key);
        return undefined;
      case 'releaseKeys':
        m.releaseKeys();
        return undefined;
      case 'setJoystick':
        m.setJoystick(cmd.port, cmd.mask);
        return undefined;
      case 'watch':
        this.ranges = cmd.ranges.map((r) => ({
          addr: r.addr & 0xffff,
          length: Math.max(0, Math.min(r.length, 0x10000)),
        }));
        return this.publishStatus();
      case 'setAudio':
        this.audio = cmd.enabled;
        m.audio(); // drop what piled up while it was off
        return undefined;
      case 'refresh':
        return this.publish();
      case 'setSource':
        this.dbg.setSource(cmd.addrs);
        return undefined;
      case 'stepInto':
        return this.move('into');
      case 'stepOver':
        return this.move('over');
      case 'runToSource':
        return this.move('source');
      case 'runToReturn': {
        const p = this.program;
        if (!p?.exit || p.returnedAt !== null) return null;
        return this.move('return', p.exit);
      }
      case 'stepOut':
        return this.move('out');
      case 'stepBack': {
        this.halt('pause');
        this.rebase();
        const ok = this.dbg.back();
        if (ok) {
          this.stop = 'step';
          this.rewind();
        }
        this.publish();
        return ok;
      }
      case 'trace':
        return this.dbg.getTrace();
      case 'recordFrames':
        m.recordFrames(cmd.map);
        return this.publishStatus();
      case 'lastFrame':
        return m.lastFrame();
      case 'currentFrame':
        return m.currentFrame();
      case 'recordSid':
        m.recordSid(cmd.on);
        return this.publishStatus();
      case 'sid': {
        const count = m.sidWriteCount() ?? 0;
        const last = Math.max(0, Math.min(cmd.last ?? 64, SID_LOG_SIZE));
        return { state: m.sid(), writes: m.sidWrites(count - last), cycles: m.cpu().cycles };
      }
    }
  }

  /** A debugger move: done now, or continued in real time by tick() until it reaches its goal. */
  private move(
    kind: 'into' | 'over' | 'source' | 'return' | 'out',
    exit: ProgramReturn | null = null,
  ): MoveInfo | null {
    this.halt('pause');
    this.rebase();
    const info = this.dbg.start(kind, undefined, exit);
    if (info) {
      this.stop = info.stop;
      this.publish();
      return info;
    }
    this.running = true;
    this.stop = null;
    this.lastTime = this.now();
    this.carry = 0;
    this.fpsWindow = { start: this.lastTime, frames: 0, fps: 0 };
    this.machine.audio();
    this.publish();
    return null;
  }

  /** Called often (every few ms) by the worker: runs the frames that are due at the current speed. */
  tick(): void {
    if (!this.running) return;
    const t = this.now();
    const due = ((t - this.lastTime) / 1000) * PAL_FPS * this.speed + this.carry;
    this.lastTime = t;
    let n = Math.floor(due);
    this.carry = due - n;
    if (n > MAX_FRAMES_PER_TICK) {
      n = MAX_FRAMES_PER_TICK;
      this.carry = 0;
    }
    if (n === 0) return;
    let stopped: PauseReason | null = null;
    for (let i = 0; i < n; i++) {
      if (this.dbg.goalActive) {
        // A debugger move going on in real time: one frame's worth of cycles at a time.
        const info = this.dbg.continue(CYCLES_PER_FRAME);
        this.frames++;
        this.fpsWindow.frames++;
        if (info) {
          stopped = info.stop;
          break;
        }
        continue;
      }
      const r = this.runFrame();
      this.frames++;
      this.fpsWindow.frames++;
      if (r !== 'limit') {
        stopped = r;
        break;
      }
    }
    if (t - this.fpsWindow.start >= 1000) {
      this.fpsWindow.fps = (this.fpsWindow.frames * 1000) / (t - this.fpsWindow.start);
      this.fpsWindow.start = t;
      this.fpsWindow.frames = 0;
    }
    if (stopped) {
      this.running = false;
      this.stop = stopped;
    }
    this.emitAudio();
    this.publish();
  }

  /** The state a status message would carry now. */
  status(): MachineStatus {
    const m = this.machine;
    return {
      running: this.running,
      stop: this.running ? null : this.stop,
      cpu: m.cpu(),
      baseCpu: this.baseCpu,
      frames: this.frames,
      speed: this.speed,
      fps: this.running ? this.fpsWindow.fps : 0,
      debug: this.dbg.status(),
      program: this.programState(),
      raster: m.raster(),
      frameSerial: m.lastFrameSerial(),
      sidSerial: m.sidWriteCount(),
      memory: this.ranges.map(({ addr, length }) => {
        const bytes = m.read(addr, length);
        const changed = m.written(addr, length); // 1 = MEM_WRITTEN
        for (let i = 0; i < length; i++) {
          if (changed[i] !== MEM_WRITTEN && bytes[i] !== this.baseMemory[(addr + i) & 0xffff]) {
            changed[i] = MEM_CHANGED;
          }
        }
        return { addr, bytes, changed };
      }),
    };
  }

  private programState(): ProgramState | null {
    const p = this.program;
    return p
      ? { entry: p.entry, sp: p.sp, returned: p.returnedAt !== null, hook: this.hook() }
      : null;
  }

  /** The first interrupt vector that points to an instruction of the program, if any (T-060). */
  private hook(): ProgramHook | null {
    for (const vector of HOOK_VECTORS) {
      const b = this.machine.read(vector, 2);
      const address = b[0]! | (b[1]! << 8);
      if (this.dbg.hasSource(address)) return { vector, address };
    }
    return null;
  }

  private setProgram(start: { entry: number; pause?: boolean } | null): void {
    this.program = start
      ? {
          entry: start.entry & 0xffff,
          pause: !!start.pause,
          exit: null,
          sp: null,
          returnedAt: null,
        }
      : null;
    this.syncBreakpoints();
  }

  /**
   * The Machine's breakpoints: the learner's, plus the program's entry until the CPU got there
   * and then its return address until it returned. Those two are one-shot and only followed
   * (runFrame), never shown as a stop, except the entry of an Assemble & step.
   */
  private syncBreakpoints(): void {
    const p = this.program;
    const own = !p ? [] : !p.exit ? [p.entry] : p.returnedAt !== null ? [] : [p.exit.pc];
    this.machine.setBreakpoints([...new Set([...this.userBreakpoints, ...own])]);
  }

  /**
   * Note where the program is, after a stop or a debugger step: its first instruction (read the
   * return address SYS pushed, as the check machine does, checks/runner.ts) or its return.
   * Returns 'entry' when that is where an Assemble & step pauses.
   */
  private follow(cpu: CpuState): 'entry' | 'followed' | null {
    const p = this.program;
    if (!p || p.returnedAt !== null) return null;
    if (!p.exit) {
      if (cpu.pc !== p.entry) return null;
      const stack = (i: number) => this.machine.read(0x100 + ((cpu.sp + i) & 0xff), 1)[0]!;
      p.exit = { pc: ((stack(1) | (stack(2) << 8)) + 1) & 0xffff, sp: (cpu.sp + 2) & 0xff };
      p.sp = cpu.sp;
      const pause = p.pause;
      p.pause = false;
      this.syncBreakpoints();
      return pause ? 'entry' : 'followed';
    }
    if (cpu.pc !== p.exit.pc || cpu.sp !== p.exit.sp) return null;
    p.returnedAt = cpu.cycles;
    this.syncBreakpoints();
    return 'followed';
  }

  /** After Back: a program that returned later than the state restored has not returned yet. */
  private rewind(): void {
    const p = this.program;
    if (p && p.returnedAt !== null && this.machine.cpu().cycles < p.returnedAt) {
      p.returnedAt = null;
      this.syncBreakpoints();
    }
  }

  /**
   * One frame of free running. A stop at a breakpoint that is only the program's entry or exit
   * (followed, not the learner's) does not stop it, unless it is an Assemble & step's entry; nor
   * does a learner's breakpoint whose condition does not hold (ADR-0017). Going on from there
   * needs nothing special: the core fires a breakpoint once per execution (T-016).
   */
  private runFrame(): PauseReason {
    for (;;) {
      // After a stop mid-frame, runFrames(1) runs to the start of the frame that was due.
      const r = this.machine.runFrames(1);
      if (r !== 'breakpoint') return r;
      const cpu = this.machine.cpu();
      const event = this.follow(cpu);
      if (event === 'entry') return 'entry';
      if (this.userBreakpoints.includes(cpu.pc)) {
        if (conditionHolds(this.when, cpu)) return 'breakpoint';
        continue;
      }
      if (event === null) return 'breakpoint';
    }
  }

  private requireBoot(): Uint8Array {
    if (!this.bootSnapshot) throw new Error('the machine has not booted yet (init first)');
    return this.bootSnapshot;
  }

  /** Remember registers and memory as they are now and forget earlier stores; status highlights differences from this. */
  private rebase(): void {
    this.baseCpu = this.machine.cpu();
    this.baseMemory = this.machine.read(0, 0x10000);
    this.machine.clearWritten();
  }

  private start(): void {
    this.rebase();
    // Resuming at a breakpoint needs nothing special: the core fires a breakpoint only at the first
    // cycle of an opcode fetch, never again while the VIC-II stalls it (T-016, stall.test.ts).
    this.running = true;
    this.stop = null;
    this.lastTime = this.now();
    this.carry = 0;
    this.fpsWindow = { start: this.lastTime, frames: 0, fps: 0 };
    this.machine.audio();
    this.publish();
  }

  /** Stop running, at an instruction boundary so registers are meaningful. */
  private halt(reason: PauseReason): void {
    if (this.dbg.goalActive) this.dbg.abort(reason);
    if (this.running) {
      this.running = false;
      this.stop = reason;
    }
    if (!this.machine.cpu().atBoundary) this.machine.step();
  }

  /** runFrames/runCycles can end mid-instruction; complete it unless the run hit a breakpoint. */
  private finish<R extends PauseReason>(r: R): R {
    if (r === 'limit' && !this.machine.cpu().atBoundary) this.machine.step();
    return r;
  }

  private emitAudio(): void {
    const samples = this.machine.audio();
    if (this.audio && this.speed === 1 && samples.length > 0) {
      this.emit({ type: 'audio', samples }, [samples.buffer]);
    }
  }

  private publishStatus(): void {
    this.emit({ type: 'status', status: this.status() });
  }

  /**
   * Emit the current frame and status (they describe the same instant). Paused, the frame is
   * the picture drawn from the machine's state now, plus the beam's real progress (FrameMessage).
   * That costs one frame of emulation with the CPU held: about 4 ms on a 2012 laptop.
   */
  private publish(): void {
    const fb = this.machine.framebuffer();
    if (this.running) {
      this.emit({ type: 'frame', width: fb.width, height: fb.height, rgba: fb.rgba }, [
        fb.rgba.buffer,
      ]);
    } else {
      const now = this.machine.framebufferNow();
      this.emit(
        { type: 'frame', width: fb.width, height: fb.height, rgba: now.rgba, beam: fb.rgba },
        [now.rgba.buffer, fb.rgba.buffer],
      );
    }
    this.publishStatus();
  }
}
