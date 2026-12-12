// MachineHost: owns one Machine, executes protocol commands on it and paces it in real time.
// Pure TS with no worker globals, so it runs under Node in tests; serve.ts wires it to a port.

import {
  CPU_HZ,
  CYCLES_PER_FRAME,
  type CpuState,
  type Machine,
  type StopReason,
} from '../emulator';
import { bootToReady, launch } from './launch';
import {
  MEM_CHANGED,
  MEM_WRITTEN,
  type Command,
  type HostMessage,
  type MachineStatus,
  type MemoryRange,
  type PauseReason,
} from './protocol';

/** PAL frames per second: 985248 / 19656 ≈ 50.12. */
export const PAL_FPS = CPU_HZ / CYCLES_PER_FRAME;
/** If the host falls behind (slow device, tab in background), it drops time beyond this. */
const MAX_FRAMES_PER_TICK = 8;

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
  private readonly machine: Machine;
  private readonly emit: Emit;
  private readonly now: () => number;

  constructor(machine: Machine, emit: Emit, now: () => number = () => performance.now()) {
    this.machine = machine;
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
        this.start();
        return range;
      }
      case 'loadPrg': {
        const range = m.loadPrg(cmd.prg);
        this.publish();
        return range;
      }
      case 'run':
        return this.start();
      case 'pause':
        this.halt('pause');
        return this.publish();
      case 'step': {
        this.halt('pause');
        this.rebase();
        const r = m.step();
        this.stop = r;
        this.publish();
        return r;
      }
      case 'stepFrame': {
        this.halt('pause');
        this.rebase();
        const r = this.finish(m.runFrames(1));
        this.frames++;
        this.stop = r === 'limit' ? 'pause' : r;
        this.publish();
        return this.stop;
      }
      case 'runFrames': {
        this.halt('pause');
        const t0 = this.now();
        const stop = this.finish(m.runFrames(cmd.n));
        const ms = this.now() - t0;
        this.frames += cmd.n;
        this.stop = stop === 'limit' ? 'pause' : stop;
        this.publish();
        return { stop, ms };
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
        m.setBreakpoints(cmd.addrs);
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
    }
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
    let stopped: StopReason | null = null;
    for (let i = 0; i < n; i++) {
      const r = this.machine.runFrames(1);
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
    if (this.running) {
      this.running = false;
      this.stop = reason;
    }
    if (!this.machine.cpu().atBoundary) this.machine.step();
  }

  /** runFrames/runCycles can end mid-instruction; complete it unless the run hit a breakpoint. */
  private finish(r: StopReason): StopReason {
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

  /** Emit the current frame and status (they describe the same instant). */
  private publish(): void {
    const fb = this.machine.framebuffer();
    this.emit({ type: 'frame', width: fb.width, height: fb.height, rgba: fb.rgba }, [
      fb.rgba.buffer,
    ]);
    this.publishStatus();
  }
}
