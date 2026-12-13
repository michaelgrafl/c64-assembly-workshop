// Messages between the UI thread (MachineClient) and the web worker that owns the Machine
// (MachineHost). Everything here is structured-clone friendly. See docs/runtime.md.

import type { C64Key, CpuState, FrameRecord, SidState, SidWrite, StopReason } from '../emulator';
import type { BreakCondition } from './condition';
import type { DebugStatus, MoveInfo, TraceEntry } from './debug';
import type { LaunchPlan } from './launch';

export interface MemoryRange {
  addr: number;
  length: number;
}

/** `changed` value: the CPU stored to this address since the last run or step began (any value). */
export const MEM_WRITTEN = 1;
/** `changed` value: no CPU store, but the value differs (an I/O register such as $D012, or a host write). */
export const MEM_CHANGED = 2;

export interface WatchedBytes {
  addr: number;
  /** As the CPU sees them now (read(), banking applied). */
  bytes: Uint8Array;
  /**
   * Per byte, compared with the moment the last run or step began: MEM_WRITTEN (1) if the CPU stored
   * to it, even the value it already held; else MEM_CHANGED (2) if its value differs; else 0.
   */
  changed: Uint8Array;
}

/**
 * Why the machine is not running: a Machine stop reason, the user/a client paused it, or
 * `entry`: a launch with `start.pause` stopped at the program's first instruction (T-041).
 */
export type PauseReason = StopReason | 'pause' | 'entry';

/**
 * Where the program started by the last `launch` with `start` is (T-041). `sp` is the stack
 * pointer at its first instruction (null until the CPU got there); `returned` is true once its
 * `rts` popped the return address BASIC's SYS pushed, i.e. it has finished and BASIC runs again.
 */
export interface ProgramState {
  entry: number;
  sp: number | null;
  returned: boolean;
  /**
   * An interrupt vector that points to an instruction of the program (T-060), so the program's
   * code runs again at the next interrupt even after it returned: `vector` is the address of the
   * vector ($0314 IRQ, $0318 NMI, or the CPU's own $FFFE / $FFFA when RAM is banked in there),
   * `address` where it points. null if none does.
   */
  hook: ProgramHook | null;
}

/** See ProgramState.hook. */
export interface ProgramHook {
  vector: number;
  address: number;
}

/** `launch` option: the program's first instruction, and whether to pause there. */
export interface LaunchStart {
  /** Address of the program's first instruction (the SYS address, not $0801 for RUN). */
  entry: number;
  /** Stop before that instruction executes (Assemble & step). */
  pause?: boolean;
}

export interface MachineStatus {
  running: boolean;
  /** Why it last stopped; null while running. */
  stop: PauseReason | null;
  cpu: CpuState;
  /** CPU state when the last run or step began (for highlighting changed registers). */
  baseCpu: CpuState;
  /** Frames run since the last boot, reset or restore by this host. */
  frames: number;
  /** Requested speed, 1 = real PAL speed (50.12 frames per second). */
  speed: number;
  /** Measured emulated frames per second over the last second while running, else 0. */
  fps: number;
  /** The watched ranges, read in the same instant as `cpu`. */
  memory: WatchedBytes[];
  /** Debugger state (debug.ts), read in the same instant as `cpu`. */
  debug: DebugStatus;
  /** The program the last `launch` started, if it said where it starts (T-041). */
  program: ProgramState | null;
  /** Where the VIC-II's raster beam is (line 0-311, cycle 0-62), read in the same instant as `cpu`. */
  raster: { line: number; cycle: number };
  /**
   * While frame recording is on (`recordFrames`, T-076): the serial of the last whole frame
   * recorded (0 until one has ended), fetched with `lastFrame`. Null while it is off.
   */
  frameSerial: number | null;
  /**
   * While the SID write log is on (`recordSid`, T-077): how many stores to the SID it has logged
   * (the newest one's serial), fetched with `sid`. Null while it is off.
   */
  sidSerial: number | null;
}

/** `sid` result: the SID's registers now and the newest logged stores (T-077). */
export interface SidReport {
  state: SidState;
  /** Oldest first; empty while the log is off. */
  writes: SidWrite[];
  /** CPU cycles now (CpuState.cycles), to say how long ago a store was. */
  cycles: number;
}

export interface InitOptions {
  /** URL of the directory with the ROM files (ROM_FILES), ending in '/'. */
  romBase: string;
  /** Sample rate of the audio the host emits. */
  sampleRate?: number;
}

/** Every command and what it resolves to. */
export interface Commands {
  /** Create the machine, boot it to READY. (snapshot kept as the boot state), start running. */
  init: { args: InitOptions; result: { bootFrames: number } };
  /** Restore the post-boot READY. state and pause. */
  boot: { args: object; result: void };
  /** Cold start (power-on), then run. */
  reset: { args: object; result: void };
  /**
   * Restore the boot state, load the PRG, queue the start command, run (launch.ts). With `start`
   * the host follows the program (status `program`); with `start.pause` it stops before the first
   * instruction (`paused` true when it got there at once, else it stops there while running).
   */
  launch: {
    args: { prg: Uint8Array; plan: LaunchPlan; start?: LaunchStart };
    result: { start: number; end: number; paused: boolean };
  };
  loadPrg: { args: { prg: Uint8Array }; result: { start: number; end: number } };
  run: { args: object; result: void };
  /** Stop at the next instruction boundary. */
  pause: { args: object; result: void };
  /** One instruction (pauses first if running). */
  step: { args: object; result: PauseReason };
  /** Run to the start of the next frame (pauses first if running). */
  stepFrame: { args: object; result: PauseReason };
  /** Run n frames as fast as possible, paused before and after (for checks and measurements). */
  runFrames: { args: { n: number }; result: { stop: StopReason; ms: number } };
  setSpeed: { args: { speed: number }; result: void };
  cpu: { args: object; result: CpuState };
  read: { args: MemoryRange; result: Uint8Array };
  readRam: { args: MemoryRange; result: Uint8Array };
  readColorRam: { args: object; result: Uint8Array };
  /** Bytes as the VIC-II sees them: RAM, and the character ROM at $1000 and $9000 (T-075). */
  readVic: { args: MemoryRange; result: Uint8Array };
  write: { args: { addr: number; bytes: Uint8Array }; result: void };
  snapshot: { args: object; result: Uint8Array };
  restore: { args: { snapshot: Uint8Array }; result: void };
  /**
   * The learner's breakpoints. With `when`, a breakpoint stops only when the condition holds
   * (T-040, ADR-0017); free running and debugger moves both go on past it otherwise.
   */
  setBreakpoints: { args: { addrs: number[]; when?: BreakCondition | null }; result: void };
  typeText: { args: { text: string }; result: void };
  /** Press / release a physical key (Machine.keyDown / keyUp): held until released. */
  keyDown: { args: { key: C64Key }; result: void };
  keyUp: { args: { key: C64Key }; result: void };
  /** Release every held key (e.g. when the screen loses focus). */
  releaseKeys: { args: object; result: void };
  setJoystick: { args: { port: 1 | 2; mask: number }; result: void };
  /** Replace the memory ranges included in every status. */
  watch: { args: { ranges: MemoryRange[] }; result: void };
  /**
   * Emit audio messages (only at speed 1 while running: at other speeds, paused and stepping there
   * is no sound). The UI turns them on only while the learner has sound on (T-077).
   */
  setAudio: { args: { enabled: boolean }; result: void };
  /** Ask for a status and a frame now. */
  refresh: { args: object; result: void };

  // The debugger (debug.ts, docs/debugger.md). A move resolves to what it did, or to null if it
  // has not reached its goal within a few frames and goes on in real time (the status then has
  // `debug.goal` set until it stops; Pause stops it).
  /** Addresses of the instructions that have a source line (for into and source). */
  setSource: { args: { addrs: number[] }; result: void };
  /** One instruction of the program; interrupts on the way run in one go. */
  stepInto: { args: object; result: MoveInfo | null };
  /** Like stepInto, but a jsr runs until its subroutine returns. */
  stepOver: { args: object; result: MoveInfo | null };
  /** Run until the CPU reaches an instruction with a source line. */
  runToSource: { args: object; result: MoveInfo | null };
  /**
   * Run until the program's last `rts` (the one that returns to BASIC's SYS) is next (T-041).
   * Null result also when there is no started, unfinished program to follow (nothing happens).
   */
  runToReturn: { args: object; result: MoveInfo | null };
  /**
   * Run until the current subroutine has returned: an `rts` (or `rti`) leaves SP above its value
   * at the start (T-109). Breakpoints stop it.
   */
  stepOut: { args: object; result: MoveInfo | null };
  /**
   * Frame recording for the raster view and frame budget (T-076): a 64 KB map of the program
   * (MAP_* bits per address, `programMap` in frame-budget.ts) switches it on, null off. The
   * raster tool turns it on while its tab is open; off, it costs nothing.
   */
  recordFrames: { args: { map: Uint8Array | null }; result: void };
  /** The last whole frame recorded, or null (recording off, or no frame has ended yet). */
  lastFrame: { args: object; result: FrameRecord | null };
  /**
   * T-124: the frame being recorded, up to the beam (`upTo`), over the one before; for the raster
   * view while paused. Read-only: it keeps the Back history (ADR-0016).
   */
  currentFrame: { args: object; result: FrameRecord | null };
  /**
   * The SID write log for the SID view (T-077): on, every CPU store to the SID is logged with when
   * it happened (Machine.recordSid). The SID tab turns it on while it is open; off, it costs
   * nothing.
   */
  recordSid: { args: { on: boolean }; result: void };
  /** The SID's registers (always) and the newest `last` logged stores (default 64). */
  sid: { args: { last?: number }; result: SidReport };
  /** Undo the newest move (step, stepFrame or one of the above). False if there is none. */
  stepBack: { args: object; result: boolean };
  /** The last TRACE_SIZE traced instructions, oldest first. */
  trace: { args: object; result: TraceEntry[] };
}

export type Op = keyof Commands;
export type Command = { [K in Op]: { op: K } & Commands[K]['args'] }[Op];
export type CommandOf<K extends Op> = { op: K } & Commands[K]['args'];
export type ResultOf<K extends Op> = Commands[K]['result'];

export interface Request {
  id: number;
  command: Command;
}

export type HostMessage =
  | { type: 'result'; id: number; ok: true; value: unknown }
  | { type: 'result'; id: number; ok: false; error: string }
  | { type: 'status'; status: MachineStatus }
  | FrameMessage
  | { type: 'audio'; samples: Float32Array };

/**
 * The C64 picture, sent with every status. While running, `rgba` is the VIC-II's picture at the
 * start of a frame. While paused, `rgba` is the picture drawn from memory and registers as they
 * are now (Machine.framebufferNow: the CPU held for one frame, the machine then put back) and
 * `beam` the picture as the VIC-II has really drawn it so far: this frame above the raster
 * line, the previous frame below it (T-022).
 */
export interface FrameMessage {
  type: 'frame';
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  beam?: Uint8ClampedArray;
}

/** postMessage on both sides: a Worker, the worker's global scope, or a MessagePort. */
export interface Port {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: 'message', listener: (e: MessageEvent) => void): void;
}
