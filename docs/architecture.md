# Architecture

A static single-page app (ADR-0002, ADR-0005). No backend.

## Modules

| Path | Owns | Depends on |
|---|---|---|
| `src/assembler/` | 6502 assembler: source text → bytes, listing, source map, diagnostics. Pure TS, no DOM. | nothing |
| `src/emulator/` | The C64 core (WebAssembly) behind the `Machine` interface. Runs in Node and in a web worker. | nothing |
| `src/checks/` | Check engine: runs a lesson's checks against a `Machine`. Pure TS. | `Machine` interface |
| `src/course/` | Lesson format, loader, progress, review queue. | checks |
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

### Machine (T-002)

```ts
export interface CpuState { a: number; x: number; y: number; sp: number; pc: number; flags: number; cycles: number }
export type StopReason = 'breakpoint' | 'limit' | 'jam';
export interface Machine {
  reset(): void;                                   // cold start
  runFrames(n: number): StopReason;                // PAL frames
  runCycles(max: number): StopReason;
  step(): void;                                    // one CPU instruction
  cpu(): CpuState;
  read(addr: number, length: number): Uint8Array;  // as the CPU sees it, without side effects
  readRam(addr: number, length: number): Uint8Array;
  write(addr: number, bytes: Uint8Array): void;
  loadPrg(prg: Uint8Array): { start: number; end: number };
  setBreakpoints(addrs: number[]): void;
  typeText(text: string): void;                    // feed the keyboard, e.g. "SYS 2064\r"
  setJoystick(port: 1 | 2, mask: number): void;
  framebuffer(): { width: number; height: number; rgba: Uint8ClampedArray };
  audio(): Float32Array;                           // samples produced since the last call
  snapshot(): Uint8Array;                          // full machine state, for step-back and resets
  restore(snapshot: Uint8Array): void;
}
export function createMachine(roms: { kernal: Uint8Array; basic: Uint8Array; chargen: Uint8Array }): Promise<Machine>;
```

In the browser the machine lives in a web worker; the UI talks to it through an async wrapper.
