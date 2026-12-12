# Architecture

A static single-page app (ADR-0002, ADR-0005). No backend.

## Modules

| Path | Owns | Depends on |
|---|---|---|
| `src/assembler/` | 6502 assembler: source text → bytes, listing, source map, diagnostics. Pure TS, no DOM. | nothing |
| `src/emulator/` | The C64 core (WebAssembly) behind the `Machine` interface. Runs in Node and in a web worker. | nothing |
| `src/checks/` | Check engine: runs a lesson's checks against a `Machine`. Pure TS. | `Machine` interface |
| `src/course/` | Lesson format, loader, progress, review queue. | checks |
| `src/runtime/` | Running programs: boot snapshot and launch, the web worker that owns the `Machine`, its message protocol and the async `MachineClient`. Pure TS apart from the worker entry. | assembler (types), emulator |
| `src/ui/` | The three panes, course map, debugger views. | everything above |
| `content/` | Lessons: Markdown with front matter, plus reference solutions. | lesson format |

Rule: `assembler`, `emulator`, `checks` and `course` must run under Node without a DOM, so the test
suite can assemble every reference solution, run it in the real emulator and evaluate its checks.

## Interfaces

These are drafts. The ticket that implements a module owns the final shape and must update this
file when it changes it.

### Assembler (T-003)

Implemented in `src/assembler/`; syntax and behaviour in `docs/assembler.md`. Full doc comments in
`src/assembler/types.ts`.

```ts
export interface Diagnostic {
  severity: 'error' | 'warning';
  code: DiagnosticCode;             // stable id, e.g. 'branch-out-of-range'; lessons may key hints on it
  message: string;                  // what is wrong, for a beginner
  hint?: string;                    // what to try
  file: string;
  line: number;                     // 1-based
  column: number;                   // 1-based
  endColumn: number;                // exclusive: the problem spans [column, endColumn) on `line`
}
export interface Segment { start: number; bytes: Uint8Array }
export interface ListingLine {
  file: string; line: number;       // one entry per source line, in assembly order
  address: number | null;           // first byte emitted, or the label's address
  bytes: Uint8Array;
  value?: number;                   // `NAME = expr` lines
  mnemonic?: string;                // instruction lines, lower case
}
export interface AssembleResult {
  ok: boolean;                      // no errors (warnings allowed)
  diagnostics: Diagnostic[];        // in source order
  segments: Segment[];              // contiguous runs of output, sorted; empty on error
  prg: Uint8Array | null;           // 2-byte load address + bytes, gaps zero; null on error or no output
  listing: ListingLine[];           // for the editor gutter; best effort on error
  labels: Record<string, number>;   // labels and constants; locals as 'scope._name'
  addressToLine: Map<number, { file: string; line: number }>;  // every emitted byte, for the debugger
}
export function assemble(files: Record<string, string>, entry: string): AssembleResult;
// `.include` paths are relative to the including file.

export function basicStub(sysAddress: number, lineNumber?: number): string; // `10 SYS <addr>` at $0801, as source
export function basicStubEnd(sysAddress: number): number;                    // first address after the stub
export const OPCODES: Record<Mnemonic, Partial<Record<Mode, number>>>;       // the official opcode table
```

### Machine (T-002, final)

Implemented in `src/emulator/machine.ts` on the floooh/chips core (ADR-0008). Files:
`machine.ts` (interface and `createMachine`), `keyboard.ts` (text → key codes, the key matrix), `c64.wasm` (built by
`tools/emulator/build.sh`), `roms-node.ts` (Node-only: `loadRoms()` reads `roms/`, ADR-0007).

```ts
export interface CpuState {
  a: number; x: number; y: number; sp: number;
  pc: number;          // address of the next instruction when atBoundary
  flags: number;       // P register, NV-BDIZC
  cycles: number;      // PHI2 cycles since cold start, including cycles stolen by the VIC-II
  atBoundary: boolean; // false only after runCycles() ran out mid-instruction
}
export type StopReason = 'limit' | 'breakpoint' | 'jam' | 'step';
export interface Roms { kernal: Uint8Array; basic: Uint8Array; chargen: Uint8Array }
export interface MachineOptions { wasm?: BufferSource | WebAssembly.Module; sampleRate?: number }
export interface Machine {
  reset(): void;                                   // cold start (power-on RAM pattern); keeps breakpoints
  runFrames(n: number): StopReason;                // until n more frames started (raster line 0)
  runCycles(max: number): StopReason;              // exact cycle budget, may stop mid-instruction
  step(): StopReason;                              // to the next instruction boundary ('step' or 'jam')
  cpu(): CpuState;
  read(addr: number, length: number): Uint8Array;  // CPU view, no side effects (read-to-clear regs stay)
  readRam(addr: number, length: number): Uint8Array;
  readColorRam(): Uint8Array;                      // 1 KB, low nibbles meaningful
  write(addr: number, bytes: Uint8Array): void;    // like CPU stores, I/O side effects included
  written(addr: number, length: number): Uint8Array; // 1 where the CPU stored since clearWritten (T-015)
  clearWritten(): void;
  loadPrg(prg: Uint8Array): { start: number; end: number };  // end = first byte after the program
  setBreakpoints(addrs: number[]): void;           // stop before executing an instruction there
  typeText(text: string): void;                    // keyboard matrix, 2 frames down / 2 up per key
  pendingKeys(): number;
  keyDown(key: C64Key): void;                      // hold a physical key (T-014); min 2 frames down / 2 up
  keyUp(key: C64Key): void;
  releaseKeys(): void;                             // all held keys up now
  heldKeys(): C64Key[];
  setJoystick(port: 1 | 2, mask: number): void;    // JOY_UP 1, DOWN 2, LEFT 4, RIGHT 8, FIRE 16
  raster(): { line: number; cycle: number };
  framebuffer(): { width: number; height: number; rgba: Uint8ClampedArray };  // 392 x 272
  framebufferIndexed(): Uint8Array;                // colour indices 0-15, same area
  audio(): Float32Array;                           // mono samples since the last call
  snapshot(): Uint8Array;                          // ~256 KB, full machine state incl. key queue and held keys
  restore(snapshot: Uint8Array): void;
}
export function createMachine(roms: Roms, options?: MachineOptions): Promise<Machine>;
export function palette(): Promise<Uint8Array[]>;  // RGBA of colour indices 0-15
// keyboard.ts: type C64Key ('A', '1', ':', 'DEL', 'RETURN', 'CRSR_DOWN', 'SHIFT_LEFT', 'CBM', 'RESTORE', …),
// KEY_MATRIX (key → line * 8 + port B bit; RESTORE 64), C64_KEYS, charToChord(ch) → { key, shift } | null
// constants: SCREEN_WIDTH 392, SCREEN_HEIGHT 272, FIRST_VISIBLE_LINE 15 (raster line of row 0),
// CYCLES_PER_LINE 63, LINES_PER_FRAME 312, CYCLES_PER_FRAME 19656, CPU_HZ 985248
```

Notes:

- One `Machine` is one wasm instance; machines are independent. Everything is synchronous and
  deterministic: the same inputs give the same states under Node and in a browser.
- `createMachine` loads `c64.wasm` next to `machine.ts` (fs under Node, `fetch` elsewhere; Vite
  emits it as an asset). Pass `options.wasm` to share one compiled `WebAssembly.Module`.
- A breakpoint or `step()` that lands where an IRQ is taken stops at the interrupted address; the
  next `step()` runs the 7-cycle interrupt entry and stops at the handler.
- `jam` means the CPU hit a JAM/KIL opcode. Only `reset()` or `restore()` gets it going again.
- Breakpoints are debugger state and are not part of snapshots; the keyboard queue is.
- Write tracking (`written`/`clearWritten`) is a 64 KB map in the core, set on every CPU write
  cycle (by CPU address, whatever the banking; the dummy write of read-modify-write instructions
  counts, `write()` and `loadPrg()` do not). Like breakpoints it is debugger state: not in
  snapshots (it does not affect emulation, and snapshots stay byte-identical whatever it holds),
  and cleared by `reset()` and `restore()`. The runtime clears it whenever a run or step begins.
- Two ways to press keys, both through the CIA 1 matrix: `typeText` queues characters (each held
  2 frames, then up 2; for scripted input), `keyDown`/`keyUp` hold physical keys like a real
  keyboard (for the live keyboard and games that scan $DC00/$DC01). Held keys keep a minimum of
  2 frames down and 2 frames up so a tap shorter than the KERNAL's scan interval registers; events
  that must wait are applied at later frame starts, in call order. The held keys, the waiting events
  and their timing are machine input state and are part of snapshots (restoring gives the same
  frames); `releaseKeys` drops them. RESTORE pulls the NMI line while held (chips' wiring; a real
  C64 is said to send only a short pulse (not verified here), and while RESTORE is held CIA 2 NMIs cannot get through
  here). No ghosting with three or more keys is modelled. The matrix positions are checked against
  the KERNAL's decode table at $EB81 and by holding every key (`keyboard.test.ts`).

In the browser the machine lives in a web worker; the UI talks to it through an async wrapper
(`src/runtime/`, below).

### Runtime (T-005)

Full description in `docs/runtime.md`; types in `src/runtime/protocol.ts`.

```ts
// launch.ts: how "Assemble & run" starts a program (boot snapshot → loadPrg → keyboard buffer)
export function bootToReady(m: Machine): number;                  // cold start until READY., returns frames
export function launchPlan(r: Pick<AssembleResult, 'prg' | 'labels'>): LaunchPlan | null;
                                                                  // { command: 'SYS 2064' | 'RUN', entry }
export function launch(m: Machine, prg: Uint8Array, plan: LaunchPlan): { start: number; end: number };

// client.ts: the machine behind a port (a web worker in the browser, a MessagePort in tests)
export class MachineClient {
  call<K extends Op>(command: { op: K } & Commands[K]['args']): Promise<Commands[K]['result']>;
  onStatus(l: (s: MachineStatus) => void): () => void;            // cpu + watched memory, same instant
  onFrame(l: (f: FrameImage) => void): () => void;
  onAudio(l: (samples: Float32Array) => void): () => void;
}
export function createWorkerClient(): { client: MachineClient; worker: Worker };
// Commands: init, boot, reset, launch, loadPrg, run, pause, step, stepFrame, runFrames, setSpeed,
// cpu, read, readRam, readColorRam, write, snapshot, restore, setBreakpoints, typeText,
// keyDown, keyUp, releaseKeys, setJoystick, watch, setAudio, refresh.
```

The check engine can use either a `Machine` directly (Node tests) or a `MachineClient` (the
browser): `launch` and `runFrames` give the same machine states in both.
