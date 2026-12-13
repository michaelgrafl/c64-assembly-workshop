// The C64 behind the Machine interface (docs/architecture.md, ADR-0008).
// The core is floooh/chips compiled to c64.wasm by tools/emulator/build.sh.
// No DOM and no Node APIs at module level: this file runs under Node (tests) and in a web worker.

import { KEY_MATRIX, isC64Key, textToKeys, type C64Key } from './keyboard';

export interface CpuState {
  a: number;
  x: number;
  y: number;
  sp: number;
  /** Address of the next instruction when `atBoundary` is true; the internal PC mid-instruction otherwise. */
  pc: number;
  /** NV-BDIZC; bit 5 and the B bit as stored in the CPU's internal P register. */
  flags: number;
  /** CPU clock cycles (PHI2 ticks, 985248 Hz) since cold start, including cycles the VIC-II stole. */
  cycles: number;
  /** True when the machine is stopped between two instructions. */
  atBoundary: boolean;
}

/**
 * Why a run stopped.
 * - `limit`: the cycle or frame budget was used up.
 * - `breakpoint`: the next instruction is at a breakpoint address (it has not executed yet).
 * - `jam`: the CPU executed a JAM/KIL opcode and is halted, as on real hardware; only reset() recovers.
 * - `step`: step() finished one instruction.
 */
export type StopReason = 'limit' | 'breakpoint' | 'jam' | 'step';

export interface Roms {
  kernal: Uint8Array; // 8192 bytes, 901227-03
  basic: Uint8Array; // 8192 bytes, 901226-01
  chargen: Uint8Array; // 4096 bytes, 901225-01
}

export interface MachineOptions {
  /** The compiled core. Defaults to loading `c64.wasm` next to this module (fs under Node, fetch elsewhere). */
  wasm?: BufferSource | WebAssembly.Module;
  /** Audio sample rate in Hz for audio(). Default 44100. */
  sampleRate?: number;
}

export interface Framebuffer {
  width: number;
  height: number;
  /** RGBA8, row-major, `width * height * 4` bytes. A fresh copy on every call. */
  rgba: Uint8ClampedArray;
}

/** Joystick bits as the CIA sees them (active high here; the machine inverts them). */
export const JOY_UP = 1;
export const JOY_DOWN = 2;
export const JOY_LEFT = 4;
export const JOY_RIGHT = 8;
export const JOY_FIRE = 16;

/** Screen geometry of framebuffer(): the visible PAL area chips decodes. Row 0 is raster line FIRST_VISIBLE_LINE. */
export const SCREEN_WIDTH = 392;
export const SCREEN_HEIGHT = 272;
/** Raster line shown in framebuffer row 0 (measured with a raster-interrupt split, see machine.test.ts). */
export const FIRST_VISIBLE_LINE = 15;
/** PAL timing (6569 VIC-II). */
export const CYCLES_PER_LINE = 63;
export const LINES_PER_FRAME = 312;
export const CYCLES_PER_FRAME = CYCLES_PER_LINE * LINES_PER_FRAME;
export const CPU_HZ = 985248;

/**
 * What the CPU did in one cycle of a recorded frame (T-076): `FrameRecord.tags[line * 63 + cycle]`.
 * Bits 0-5 are the class: TAG_OTHER and the rest below, or TAG_PART + n - 1 for the program's
 * own code in part n (`recordFrames`); TAG_IN_IRQ is set while an interrupt is being served.
 */
export const TAG_OTHER = 0; // not the program and not called by it: BASIC, the KERNAL's own loop
export const TAG_STOLEN = 1; // the VIC-II held the CPU for a bad line
export const TAG_IRQ = 2; // serving an interrupt outside the program (the KERNAL's handler)
export const TAG_CALL = 3; // a subroutine outside the program that the program called with jsr
export const TAG_WAIT = 4; // the program's own idle-wait loop
export const TAG_SPRITE = 5; // the VIC-II held the CPU to fetch sprite data (T-124)
export const TAG_PART = 8; // the program's own code, part 1
export const TAG_IN_IRQ = 0x40;
export const TAG_CLASS = 0x3f;
/** The most parts `recordFrames` tells apart. */
export const MAX_PARTS = 56;

/** recordFrames' map, per address: the part (1-MAX_PARTS) of an instruction of the program. */
export const MAP_PART = 0x3f;
/** Count the executions of the instruction at this address (a label). At most 256 addresses. */
export const MAP_COUNT = 0x40;
/** The instruction belongs to an idle-wait loop: its cycles are waiting, not work. */
export const MAP_WAIT = 0x80;

export type FrameEvent =
  /** The CPU wrote `value` to VIC-II register `reg` ($00-$3F); `irqLine`: the raster IRQ line after it. */
  | {
      kind: 'write';
      line: number;
      cycle: number;
      reg: number;
      value: number;
      pc: number;
      irqLine: number;
    }
  /** The CPU took an interrupt; `handler`: where it went, `pc`: the instruction it interrupted, `latch`: $D019. */
  | { kind: 'irq'; line: number; cycle: number; handler: number; pc: number; latch: number }
  /** An interrupt's handler returned (rti) to `to`. */
  | { kind: 'rti'; line: number; cycle: number; to: number };

/** One whole frame (raster line 0 to 311) as recorded by `recordFrames`. */
export interface FrameRecord {
  /** Frames recorded since recording was switched on; increases by one per frame. */
  serial: number;
  /** The machine's frame count when it ended. */
  frame: number;
  /** False for the first frame, which recording joined midway. */
  complete: boolean;
  /** CYCLES_PER_FRAME tags, index `line * CYCLES_PER_LINE + cycle` (cycle 0-62). */
  tags: Uint8Array;
  /** In order; at most 256 (`lostEvents` more were dropped). */
  events: FrameEvent[];
  lostEvents: number;
  /** At the frame's start: the raster IRQ line ($D011 bit 7 and $D012) and $D01A. */
  irqLine: number;
  irqMask: number;
  /** Executions in the frame of each address marked MAP_COUNT. */
  counts: Map<number, number>;
  /**
   * Only from `currentFrame` (T-124): the beam, as an index into `tags`. Tags below it are the
   * frame's being recorded, the others the frame before's.
   */
  upTo?: number;
}

/** Where a SID voice's envelope is (T-077): `decay` includes holding at the sustain level. */
export type EnvelopePhase = 'off' | 'attack' | 'decay' | 'release';
const ENV_PHASES: EnvelopePhase[] = ['off', 'attack', 'decay', 'release'];

/**
 * The SID's registers as the chip holds them (T-077). The CPU cannot read them back ($D400-$D418
 * are write-only), so they come from the emulated chip, which keeps every written value. Bits the
 * chip ignores read 0: bits 4-7 of $D403/$D40A/$D411, bit 3 of $D417 (EXT IN), bits 3-7 of $D415.
 */
export interface SidState {
  /** 25 bytes: $D400-$D418. */
  regs: Uint8Array;
  /** Each voice's envelope level now, 0-255 (voice 3's is also $D41C). */
  envelope: number[];
  phase: EnvelopePhase[];
  /** Voice 3's oscillator, upper 8 bits ($D41B). */
  osc3: number;
}

/** One CPU store to the SID, logged while `recordSid` is on (T-077). */
export interface SidWrite {
  /** 1 for the first store logged since recording was switched on, then counting up. */
  serial: number;
  /** CPU cycles since cold start (CpuState.cycles) and the machine's frame count at the store. */
  cycles: number;
  frame: number;
  /** Where the raster beam was: line 0-311, cycle 0-62. */
  line: number;
  cycle: number;
  /** SID register $00-$1F (the address minus $D400; the SID repeats every 32 bytes up to $D7FF). */
  reg: number;
  value: number;
  /** The instruction that stored. */
  pc: number;
}

/**
 * The rate at which the core really produces samples when asked for `requested` Hz: chips' SID
 * counts the sample period in 1/16 cycles as an integer (m6581_init: `sample_period =
 * tick_hz * 16 / sound_hz`), so 44100 Hz requested gives 985248 * 16 / 357 = 44156.6 samples per
 * emulated second. Measured in sid.test.ts.
 */
export function coreSampleRate(requested: number): number {
  return (CPU_HZ * 16) / Math.floor((CPU_HZ * 16) / requested);
}

/** How many SID stores `sidWrites` keeps (the newest). */
export const SID_LOG_SIZE = 2048;

export interface Machine {
  /** Cold start: power-on RAM pattern, all chips reset, cycle counter 0. Breakpoints are kept. */
  reset(): void;
  /** Run until `n` more PAL frames have started (the VIC-II reached raster line 0), or a stop. */
  runFrames(n: number): StopReason;
  /** Run at most `max` cycles. May stop mid-instruction when the budget runs out. */
  runCycles(max: number): StopReason;
  /** Run to the next instruction boundary: one instruction, or the 7-cycle interrupt entry if an IRQ/NMI is taken. */
  step(): StopReason;
  cpu(): CpuState;
  /** Bytes as the CPU sees them now (ROM/RAM/I/O banking applied), without side effects. */
  read(addr: number, length: number): Uint8Array;
  /** The 64 KB RAM underneath ROM and I/O. */
  readRam(addr: number, length: number): Uint8Array;
  /** The 1 KB colour RAM ($D800). Only the low nibble is meaningful. */
  readColorRam(): Uint8Array;
  /**
   * Bytes as the VIC-II sees them (T-075), `addr` counting in the CPU's 64 KB (the VIC bank
   * included): RAM, except the character ROM at $1000-$1FFF and $9000-$9FFF. The VIC-II never sees
   * I/O, BASIC or the KERNAL, only the RAM under them. Bauer, "The MOS 6567/6569 video controller
   * (VIC-II)", 2.4.2; chips' `mem_vic` map (c64.h, `_c64_init_memory_map`) does the same.
   */
  readVic(addr: number, length: number): Uint8Array;
  /**
   * 1 for each address the CPU stored to since the last clearWritten() (or cold start / restore),
   * even if it stored the value that was already there; 0 elsewhere. CPU address space: a store to
   * $D020 counts whether it reached the VIC-II or RAM. Includes the dummy write of read-modify-write
   * instructions (INC, ASL, …), which the 6502 also puts on the bus. write() and loadPrg() are not
   * CPU stores and do not count.
   */
  written(addr: number, length: number): Uint8Array;
  /** Forget which addresses were written. */
  clearWritten(): void;
  /** Store bytes as CPU writes would, including I/O side effects (e.g. $D020 sets the border). */
  write(addr: number, bytes: Uint8Array): void;
  /** Copy a PRG (2-byte load address + data) into RAM, like LOAD"…",8,1, and set BASIC's end-of-program pointers. */
  loadPrg(prg: Uint8Array): { start: number; end: number };
  /** Replace the breakpoint set. A run stops before executing an instruction at any of these addresses. */
  setBreakpoints(addrs: number[]): void;
  /** Queue key presses through the keyboard matrix. Each key is held 2 frames, then released for 2. `\r` or `\n` is RETURN. */
  typeText(text: string): void;
  /** Keys still waiting to be typed (including the one in progress). */
  pendingKeys(): number;
  /**
   * Press a physical key and keep it down until keyUp (a live keyboard; for games that read the
   * matrix). A key stays down at least 2 frames and up at least 2 frames before it changes again,
   * so a tap shorter than the KERNAL's scan interval still registers; events that must wait are
   * applied at later frame starts, in call order. Pressing a held key does nothing.
   * RESTORE pulls the NMI line while held.
   */
  keyDown(key: C64Key): void;
  /** Release a key pressed with keyDown (after its minimum hold time). Releasing an up key does nothing. */
  keyUp(key: C64Key): void;
  /** Release every key held with keyDown at once and drop events still waiting. typeText's queue is not affected. */
  releaseKeys(): void;
  /** Keys down in the matrix now (from keyDown, not typeText), in matrix order. */
  heldKeys(): C64Key[];
  /** Set a joystick's state: a mask of JOY_* bits; 0 releases everything. */
  setJoystick(port: 1 | 2, mask: number): void;
  /** Current raster line (0–311) and cycle within the line (0–62) of the VIC-II. */
  raster(): { line: number; cycle: number };
  /**
   * The picture as the VIC-II has drawn it so far. Mid-frame, rows above the raster beam are from
   * this frame and the rest from the previous one.
   */
  framebuffer(): Framebuffer;
  /**
   * The picture the VIC-II would draw from memory and chip registers as they are now: one frame
   * run with the CPU held off the bus (RDY low, so it executes nothing), then every byte of the
   * machine put back. Cycle and frame counts, write tracking, audio and snapshots are unchanged.
   * Mid-frame writes of a raster split all show with their current value. (T-022)
   */
  framebufferNow(): Framebuffer;
  /** Colour-index framebuffer of the visible area (values 0–15), SCREEN_WIDTH × SCREEN_HEIGHT. */
  framebufferIndexed(): Uint8Array;
  /** Mono float samples produced since the last call (at most ~0.37 s at 44.1 kHz are kept). */
  audio(): Float32Array;
  /** Full machine state, for step-back and resets. Restoring it and running reproduces the same states. */
  snapshot(): Uint8Array;
  restore(snapshot: Uint8Array): void;
  /**
   * Frame recording for the raster view and frame budget (T-076): with a 64 KB map (MAP_* bits
   * per address) every cycle of every frame is tagged and video register writes and interrupts
   * are logged; null switches it off (then it costs nothing). Not part of snapshots.
   */
  recordFrames(map: Uint8Array | null): void;
  /** The last whole frame recorded, or null if recording is off or no frame has ended yet. */
  lastFrame(): FrameRecord | null;
  /**
   * T-124: the frame being recorded, for a paused machine. `upTo` is the beam: `tags` below that
   * index are this frame's, from there on still the frame before's; `events` are this frame's so
   * far, then the frame before's from the beam on; `counts` are this frame's so far. Null while
   * recording is off.
   */
  currentFrame(): FrameRecord | null;
  /** Its serial (0: none yet), cheaply; null while recording is off. */
  lastFrameSerial(): number | null;
  /** The SID's registers and envelopes now (always available, costs nothing until called). */
  sid(): SidState;
  /**
   * Log every CPU store to the SID (on) or not (off, the default; then it costs nothing). Switching
   * either way empties the log. Not part of snapshots: restore drops the stores later than the
   * restored state (if the ring had already overwritten some of the earlier ones, it empties the
   * log and counts from 0 again), cold start drops all.
   */
  recordSid(on: boolean): void;
  /** Stores logged since recording was switched on (the newest's serial); null while it is off. */
  sidWriteCount(): number | null;
  /** The logged stores with a serial above `since`, oldest first; at most the newest SID_LOG_SIZE. */
  sidWrites(since?: number): SidWrite[];
}

interface Exports {
  memory: WebAssembly.Memory;
  c64w_rom_buffer(): number;
  c64w_io_buffer(): number;
  c64w_ram(): number;
  c64w_color_ram(): number;
  c64w_breakpoints(): number;
  c64w_written(): number;
  c64w_clear_written(): void;
  c64w_palette(): number;
  c64w_set_sample_rate(hz: number): void;
  c64w_cold_start(): void;
  c64w_run_cycles(max: number): number;
  c64w_run_frames(n: number): number;
  c64w_step(): number;
  c64w_set_breakpoint_count(n: number): void;
  c64w_a(): number;
  c64w_x(): number;
  c64w_y(): number;
  c64w_s(): number;
  c64w_p(): number;
  c64w_pc(): number;
  c64w_at_boundary(): number;
  c64w_cycles(): number;
  c64w_raster_line(): number;
  c64w_raster_cycle(): number;
  c64w_peek_range(addr: number, len: number): void;
  c64w_poke_range(addr: number, len: number): void;
  c64w_queue_key(code: number): number;
  c64w_key_queue_length(): number;
  c64w_key_event(key: number, down: number): number;
  c64w_release_keys(): void;
  c64w_key_held(key: number): number;
  c64w_joystick(port: number, mask: number): void;
  c64w_framebuffer(): number;
  c64w_held_framebuffer(): number;
  c64w_fb_indexed(): number;
  c64w_fb_stride(): number;
  c64w_audio_available(): number;
  c64w_audio_ring(): number;
  c64w_audio_read_pos(): number;
  c64w_audio_consume(n: number): void;
  c64w_audio_ring_size(): number;
  c64w_snapshot_size(): number;
  c64w_snapshot_out(): number;
  c64w_save(): void;
  c64w_load(): number;
  c64w_rec_enable(on: number): void;
  c64w_rec_map(): number;
  c64w_rec_counted(): number;
  c64w_rec_last_tags(): number;
  c64w_rec_last_events(): number;
  c64w_rec_last_header(): number;
  c64w_rec_last_counts(): number;
  c64w_rec_count_addrs(): number;
  c64w_rec_cur_tags(): number;
  c64w_rec_cur_events(): number;
  c64w_rec_cur_header(): number;
  c64w_rec_cur_counts(): number;
  c64w_rec_beam(): number;
  c64w_sid_state(): number;
  c64w_sid_log_enable(on: number): void;
  c64w_sid_log(): number;
  c64w_sid_log_total(): number;
  c64w_sid_log_valid(): number;
  c64w_sid_log_size(): number;
  c64w_sid_event_size(): number;
}

const STOP: StopReason[] = ['limit', 'breakpoint', 'jam', 'step'];
const ROM_SIZES = { chargen: 0x1000, basic: 0x2000, kernal: 0x2000 } as const;

async function loadDefaultWasm(): Promise<BufferSource> {
  const url = new URL('./c64.wasm', import.meta.url);
  const isNode = typeof process !== 'undefined' && typeof process.versions?.node === 'string';
  if (isNode && url.protocol === 'file:') {
    const fsName = 'node:fs/promises';
    const fs = (await import(/* @vite-ignore */ fsName)) as typeof import('node:fs/promises');
    return fs.readFile(url);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`could not load ${url.href}: HTTP ${res.status}`);
  return res.arrayBuffer();
}

function matrixIndex(key: string): number {
  if (!isC64Key(key)) throw new Error(`${JSON.stringify(key)} is not a C64 key`);
  return KEY_MATRIX[key];
}

function checkRoms(roms: Roms): void {
  for (const [name, size] of Object.entries(ROM_SIZES)) {
    const rom = roms[name as keyof Roms];
    if (!(rom instanceof Uint8Array) || rom.length !== size) {
      throw new Error(
        `${name} ROM must be ${size} bytes, got ${rom?.length ?? 'none'} (see roms/README.md)`,
      );
    }
  }
}

export async function createMachine(roms: Roms, options: MachineOptions = {}): Promise<Machine> {
  checkRoms(roms);
  const source = options.wasm ?? (await loadDefaultWasm());
  const module = source instanceof WebAssembly.Module ? source : await WebAssembly.compile(source);
  const instance = await WebAssembly.instantiate(module, {});
  const w = instance.exports as unknown as Exports;
  const mem = () => new Uint8Array(w.memory.buffer);

  const romBuf = w.c64w_rom_buffer();
  mem().set(roms.chargen, romBuf);
  mem().set(roms.basic, romBuf + 0x1000);
  mem().set(roms.kernal, romBuf + 0x3000);
  w.c64w_set_sample_rate(options.sampleRate ?? 44100);
  w.c64w_cold_start();

  let breakpoints: number[] = [];
  let recording = false;

  /** A frame record read from the core's buffers (rec_header_t, tags, rec_event_t[], counts). */
  const frameAt = (
    header: number,
    tagsPtr: number,
    eventsPtr: number,
    countsPtr: number,
  ): FrameRecord => {
    const buf = w.memory.buffer;
    const h = new DataView(buf, header, 40); // rec_header_t
    const numEvents = h.getUint32(8, true);
    const numCounts = h.getUint32(24, true);
    const tags = new Uint8Array(buf, tagsPtr, CYCLES_PER_FRAME).slice();
    const ev = new DataView(buf, eventsPtr, numEvents * 12);
    const events: FrameEvent[] = [];
    for (let i = 0; i < numEvents; i++) {
      const o = i * 12;
      const line = ev.getUint16(o, true);
      const cycle = ev.getUint8(o + 2);
      const kind = ev.getUint8(o + 3);
      const a = ev.getUint16(o + 4, true);
      const b = ev.getUint16(o + 6, true);
      const pc = ev.getUint16(o + 8, true);
      const value = ev.getUint8(o + 10);
      if (kind === 1) events.push({ kind: 'write', line, cycle, reg: a, value, pc, irqLine: b });
      else if (kind === 2) events.push({ kind: 'irq', line, cycle, handler: a, pc, latch: value });
      else if (kind === 3) events.push({ kind: 'rti', line, cycle, to: a });
    }
    const counts = new Map<number, number>();
    const addrs = new Uint16Array(buf, w.c64w_rec_count_addrs(), numCounts);
    const n = new Uint32Array(buf, countsPtr, numCounts);
    for (let i = 0; i < numCounts; i++) counts.set(addrs[i]!, n[i]!);
    return {
      serial: h.getUint32(0, true),
      frame: h.getFloat64(32, true),
      complete: h.getUint32(4, true) !== 0,
      tags,
      events,
      lostEvents: h.getUint32(12, true),
      irqLine: h.getUint32(16, true),
      irqMask: h.getUint32(20, true),
      counts,
    };
  };
  let recordingSid = false;
  if (w.c64w_sid_log_size() !== SID_LOG_SIZE || w.c64w_sid_event_size() !== 24) {
    throw new Error('c64.wasm does not match machine.ts (SID log); rebuild it');
  }
  const stop = (code: number): StopReason => STOP[code] ?? 'limit';
  const IO_MAX = 0x10000;

  const rgbaAt = (ptr: number): Framebuffer => {
    const bytes = SCREEN_WIDTH * SCREEN_HEIGHT * 4;
    const rgba = new Uint8ClampedArray(bytes);
    rgba.set(mem().subarray(ptr, ptr + bytes));
    return { width: SCREEN_WIDTH, height: SCREEN_HEIGHT, rgba };
  };

  const machine: Machine = {
    reset() {
      w.c64w_cold_start();
    },
    runFrames(n) {
      return stop(w.c64w_run_frames(Math.max(0, Math.floor(n))));
    },
    runCycles(max) {
      return stop(w.c64w_run_cycles(Math.max(0, Math.floor(max))));
    },
    step() {
      return stop(w.c64w_step());
    },
    cpu() {
      return {
        a: w.c64w_a(),
        x: w.c64w_x(),
        y: w.c64w_y(),
        sp: w.c64w_s(),
        pc: w.c64w_pc(),
        flags: w.c64w_p(),
        cycles: w.c64w_cycles(),
        atBoundary: w.c64w_at_boundary() !== 0,
      };
    },
    read(addr, length) {
      const len = Math.max(0, Math.min(length, IO_MAX));
      w.c64w_peek_range(addr & 0xffff, len);
      return mem().slice(w.c64w_io_buffer(), w.c64w_io_buffer() + len);
    },
    readRam(addr, length) {
      const out = new Uint8Array(Math.max(0, Math.min(length, IO_MAX)));
      const ram = mem().subarray(w.c64w_ram(), w.c64w_ram() + 0x10000);
      for (let i = 0; i < out.length; i++) out[i] = ram[(addr + i) & 0xffff]!;
      return out;
    },
    written(addr, length) {
      const out = new Uint8Array(Math.max(0, Math.min(length, IO_MAX)));
      const map = mem().subarray(w.c64w_written(), w.c64w_written() + 0x10000);
      for (let i = 0; i < out.length; i++) out[i] = map[(addr + i) & 0xffff]!;
      return out;
    },
    clearWritten() {
      w.c64w_clear_written();
    },
    readColorRam() {
      return mem().slice(w.c64w_color_ram(), w.c64w_color_ram() + 0x400);
    },
    readVic(addr, length) {
      const out = new Uint8Array(Math.max(0, Math.min(length, IO_MAX)));
      const all = mem();
      const ram = all.subarray(w.c64w_ram(), w.c64w_ram() + 0x10000);
      // the ROM image the machine was started with (c64w_rom_buffer keeps it; chargen first)
      const chars = all.subarray(romBuf, romBuf + 0x1000);
      for (let i = 0; i < out.length; i++) {
        const a = (addr + i) & 0xffff;
        out[i] = (a & 0x7000) === 0x1000 ? chars[a & 0xfff]! : ram[a]!;
      }
      return out;
    },
    write(addr, bytes) {
      for (let off = 0; off < bytes.length; off += IO_MAX) {
        const chunk = bytes.subarray(off, off + IO_MAX);
        mem().set(chunk, w.c64w_io_buffer());
        w.c64w_poke_range((addr + off) & 0xffff, chunk.length);
      }
    },
    loadPrg(prg) {
      if (prg.length < 3)
        throw new Error('PRG must have a 2-byte load address and at least one data byte');
      const start = prg[0]! | (prg[1]! << 8);
      const data = prg.subarray(2);
      if (start + data.length > 0x10000) throw new Error('PRG does not fit below $FFFF');
      const ram = mem().subarray(w.c64w_ram(), w.c64w_ram() + 0x10000);
      ram.set(data, start);
      const end = start + data.length; // first address after the program, as LOAD leaves it
      // Pointers BASIC sets after a LOAD and CLR: VARTAB $2D, ARYTAB $2F, STREND $31 all point just past
      // the program, and $AE/$AF holds the KERNAL's end-of-load address. Addresses per "Mapping the
      // Commodore 64" (S. Leemon, 1984), zero page entries $2D-$32 and $AE-$AF.
      for (const zp of [0x2d, 0x2f, 0x31, 0xae]) {
        ram[zp] = end & 0xff;
        ram[zp + 1] = end >> 8;
      }
      return { start, end };
    },
    setBreakpoints(addrs) {
      const table = mem().subarray(w.c64w_breakpoints(), w.c64w_breakpoints() + 0x10000);
      for (const a of breakpoints) table[a] = 0;
      breakpoints = [...new Set(addrs.map((a) => a & 0xffff))];
      for (const a of breakpoints) table[a] = 1;
      w.c64w_set_breakpoint_count(breakpoints.length);
    },
    typeText(text) {
      for (const code of textToKeys(text)) {
        if (!w.c64w_queue_key(code)) throw new Error('keyboard queue is full (256 keys)');
      }
    },
    pendingKeys() {
      return w.c64w_key_queue_length();
    },
    keyDown(key) {
      w.c64w_key_event(matrixIndex(key), 1);
    },
    keyUp(key) {
      w.c64w_key_event(matrixIndex(key), 0);
    },
    releaseKeys() {
      w.c64w_release_keys();
    },
    heldKeys() {
      return (Object.keys(KEY_MATRIX) as C64Key[]).filter(
        (k) => w.c64w_key_held(KEY_MATRIX[k]) !== 0,
      );
    },
    setJoystick(port, mask) {
      w.c64w_joystick(port, mask & 0x1f);
    },
    raster() {
      return { line: w.c64w_raster_line(), cycle: w.c64w_raster_cycle() };
    },
    framebuffer() {
      return rgbaAt(w.c64w_framebuffer());
    },
    framebufferNow() {
      return rgbaAt(w.c64w_held_framebuffer());
    },
    framebufferIndexed() {
      const base = w.c64w_fb_indexed();
      const stride = w.c64w_fb_stride();
      const m = mem();
      const out = new Uint8Array(SCREEN_WIDTH * SCREEN_HEIGHT);
      for (let y = 0; y < SCREEN_HEIGHT; y++) {
        const row = m.subarray(base + y * stride, base + y * stride + SCREEN_WIDTH);
        for (let x = 0; x < SCREEN_WIDTH; x++) out[y * SCREEN_WIDTH + x] = row[x]! & 0x0f;
      }
      return out;
    },
    audio() {
      const n = w.c64w_audio_available();
      const size = w.c64w_audio_ring_size();
      const ring = new Float32Array(w.memory.buffer, w.c64w_audio_ring(), size);
      const out = new Float32Array(n);
      let pos = w.c64w_audio_read_pos();
      for (let i = 0; i < n; i++) {
        out[i] = ring[pos]!;
        pos = (pos + 1) % size;
      }
      w.c64w_audio_consume(n);
      return out;
    },
    snapshot() {
      w.c64w_save();
      const ptr = w.c64w_snapshot_out();
      return mem().slice(ptr, ptr + w.c64w_snapshot_size());
    },
    restore(snapshot) {
      if (snapshot.length !== w.c64w_snapshot_size()) {
        throw new Error(
          `snapshot has ${snapshot.length} bytes, expected ${w.c64w_snapshot_size()}`,
        );
      }
      mem().set(snapshot, w.c64w_snapshot_out());
      if (!w.c64w_load()) throw new Error('not a snapshot from this emulator build');
    },
    recordFrames(map) {
      if (map && map.length !== 0x10000) throw new Error('the frame map must have 65536 bytes');
      recording = !!map;
      if (map) {
        mem().set(map, w.c64w_rec_map());
        w.c64w_rec_counted();
      }
      w.c64w_rec_enable(map ? 1 : 0);
    },
    lastFrameSerial() {
      if (!recording) return null;
      return new DataView(w.memory.buffer, w.c64w_rec_last_header(), 4).getUint32(0, true);
    },
    lastFrame() {
      if (!recording) return null;
      const r = frameAt(
        w.c64w_rec_last_header(),
        w.c64w_rec_last_tags(),
        w.c64w_rec_last_events(),
        w.c64w_rec_last_counts(),
      );
      return r.serial === 0 ? null : r;
    },
    currentFrame() {
      if (!recording) return null;
      const cur = frameAt(
        w.c64w_rec_cur_header(),
        w.c64w_rec_cur_tags(),
        w.c64w_rec_cur_events(),
        w.c64w_rec_cur_counts(),
      );
      const upTo = Math.min(w.c64w_rec_beam(), CYCLES_PER_FRAME);
      const at = (e: FrameEvent) => e.line * CYCLES_PER_LINE + e.cycle;
      const before =
        cur.serial > 0
          ? frameAt(
              w.c64w_rec_last_header(),
              w.c64w_rec_last_tags(),
              w.c64w_rec_last_events(),
              w.c64w_rec_last_counts(),
            )
          : null;
      return {
        ...cur,
        serial: cur.serial + 1,
        events: [...cur.events, ...(before?.events.filter((e) => at(e) >= upTo) ?? [])],
        upTo,
      };
    },
    sid() {
      const b = mem().slice(w.c64w_sid_state(), w.c64w_sid_state() + 32);
      return {
        regs: b.slice(0, 25),
        envelope: [b[25]!, b[26]!, b[27]!],
        phase: [28, 29, 30].map((i) => ENV_PHASES[b[i]!] ?? 'off'),
        osc3: b[31]!,
      };
    },
    recordSid(on) {
      recordingSid = on;
      w.c64w_sid_log_enable(on ? 1 : 0);
    },
    sidWriteCount() {
      return recordingSid ? w.c64w_sid_log_total() : null;
    },
    sidWrites(since = 0) {
      if (!recordingSid) return [];
      const total = w.c64w_sid_log_total();
      const first = Math.max(since, total - w.c64w_sid_log_valid(), 0);
      const d = new DataView(w.memory.buffer, w.c64w_sid_log(), SID_LOG_SIZE * 24); // sid_event_t
      const out: SidWrite[] = [];
      for (let n = first; n < total; n++) {
        const o = (n % SID_LOG_SIZE) * 24;
        out.push({
          serial: n + 1,
          cycles: d.getFloat64(o, true),
          frame: d.getFloat64(o + 8, true),
          line: d.getUint16(o + 16, true),
          cycle: d.getUint8(o + 18),
          reg: d.getUint8(o + 19),
          pc: d.getUint16(o + 20, true),
          value: d.getUint8(o + 22),
        });
      }
      return out;
    },
  };
  return machine;
}

/** The 16-colour palette used by framebuffer(), as RGBA8 bytes per colour index (Pepto's PAL palette, from chips). */
export async function palette(
  machineWasm?: BufferSource | WebAssembly.Module,
): Promise<Uint8Array[]> {
  const source = machineWasm ?? (await loadDefaultWasm());
  const module = source instanceof WebAssembly.Module ? source : await WebAssembly.compile(source);
  const w = (await WebAssembly.instantiate(module, {})).exports as unknown as Exports;
  const p = w.c64w_palette();
  const bytes = new Uint8Array(w.memory.buffer);
  return Array.from({ length: 16 }, (_, i) => bytes.slice(p + i * 4, p + i * 4 + 4));
}
