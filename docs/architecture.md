# Architecture

A static single-page app (ADR-0002, ADR-0005). No backend.

## Modules

| Path | Owns | Depends on |
|---|---|---|
| `src/assembler/` | 6502 assembler: source text → bytes, listing, source map, diagnostics. Pure TS, no DOM. | nothing |
| `src/emulator/` | The C64 core (WebAssembly) behind the `Machine` interface. Runs in Node and in a web worker. | nothing |
| `src/checks/` | Check engine: runs a lesson's checks against a `Machine`. Pure TS. | `Machine` interface, `runtime/launch.ts` (boot and launch) |
| `src/course/` | Lesson format, loader, progress and its storage, the check service, review queue. | checks |
| `src/runtime/` | Running programs: boot snapshot and launch, the web worker that owns the `Machine`, its message protocol and the async `MachineClient`. Pure TS apart from the worker entry. | assembler (types), emulator |
| `src/reference/` | The Reference tab's data (T-078): instructions with modes, bytes, cycles and flags (`timing.ts`, measured in the emulator by `timing.test.ts`), the one-line texts, landmarks, which lesson introduces what, the search. Pure TS. The tab itself is `src/ui/reference/`. | assembler, course (lesson types, LANDMARKS) |
| `src/ui/` | The three panes, course map, debugger views, the tools in the C64 pane (`src/ui/tools/`). | everything above |
| `content/` | Lessons: Markdown with front matter, plus reference solutions. | lesson format |

Rule: `assembler`, `emulator`, `checks`, `course` and `reference` must run under Node without a DOM, so the test
suite can assemble every reference solution, run it in the real emulator and evaluate its checks.

## Interfaces

The shapes as built, shortened. The types in the code are the truth; a ticket that changes an
interface updates this file.

### Assembler (T-003)

Implemented in `src/assembler/`; syntax and behaviour in `docs/assembler.md`. Full doc comments in
`src/assembler/types.ts`.

```ts
export interface Diagnostic {
  severity: 'error' | 'warning';
  code: DiagnosticCode;             // stable id, e.g. 'branch-out-of-range'; lessons may key hints on it
                                    // (all codes at runtime: DIAGNOSTIC_CODES)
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
  readVic(addr: number, length: number): Uint8Array; // as the VIC-II sees it: RAM, char ROM at $1000/$9000 (T-075)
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
  framebuffer(): { width: number; height: number; rgba: Uint8ClampedArray };  // 392 x 272, as drawn so far
  framebufferNow(): { width: number; height: number; rgba: Uint8ClampedArray }; // drawn from memory now (T-022)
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
- When the VIC-II stalls the CPU (bad lines, sprite DMA), a breakpoint still stops once per
  execution and `step()` still runs exactly one instruction (T-016): the core stops at the first
  cycle of the opcode fetch, and the cycles stolen there are counted in the next `step()`, so a
  step's `cycles` difference is the true elapsed time (at least the instruction's own cycles). If
  `runCycles()` runs out during a stalled fetch, `cpu()` reports `atBoundary` at that instruction,
  and resuming does not stop at its breakpoint again. This needs no extra state: the stall is read
  from the CPU pins, which are part of the snapshot (`stall.test.ts`).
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
// cpu, read, readRam, readColorRam, readVic, write, snapshot, restore, setBreakpoints, typeText,
// keyDown, keyUp, releaseKeys, setJoystick, watch, setAudio, refresh; debugger (T-006): setSource,
// stepInto, stepOver, runToSource, stepBack, trace; runToReturn (T-041); stepOut (T-109); the tools:
// recordFrames, lastFrame, currentFrame, recordSid, sid.
// launch { prg, plan, start?: { entry, pause? } }: follow the program; pause at its entry (T-041).
// setBreakpoints { addrs, when? }: when = { register, op, value } (condition.ts, T-040, ADR-0017).

// debug.ts: the debugger's machine side, owned by MachineHost (ADR-0016, docs/debugger.md)
export class Debugger { /* moves, reverse-diff step-back history, 256-entry trace */ }
export function isInterruptEntry(before, after, stack): boolean; // IRQ/NMI taken in that step
```

Every status also carries `debug` (the 3 bytes at the PC, how many moves Back can undo, the move
still running, a trace version, the last move) and `program` (T-041: the launched program's entry,
the SP there, and whether it has returned to BASIC). Commands that are not in `KEEPS_HISTORY`
(`host.ts`) clear the step-back history: add new read-only commands there.

The check engine can use either a `Machine` directly (Node tests) or a `MachineClient` (the
browser): `launch` and `runFrames` give the same machine states in both.

### Checks (T-004)

Implemented in `src/checks/`; check kinds, messages and the run procedure in
`docs/lesson-format.md`. Node-only helper for tests: `runner-node.ts` (`nodeRunner()`, one booted
runner per process).

```ts
export interface RunOptions { entry: number; frames: number; stop: 'return' | 'frames' } // default $0810, 50, 'return'
export type CheckSpec = { id: string; title: string } & (
  | { kind: 'assembles' }
  | { kind: 'memory'; range: Range; equals: number | number[]; mask?: number }
  | { kind: 'unchanged'; range: Range; except: Range[]; mask?: number }
  | { kind: 'register'; register: 'a' | 'x' | 'y' | 'sp'; equals: number }
  | { kind: 'flag'; flag: 'n' | 'v' | 'd' | 'i' | 'z' | 'c'; set: boolean }
  | { kind: 'returns'; frames: number }
  | { kind: 'cycles'; max: number }
  | { kind: 'uses' | 'avoids'; instruction: Mnemonic }
  | { kind: 'text' | 'count' | 'ink' | 'change' | 'sprite' | 'sprite-moves' | 'picture' | 'sid'; … }
  | { kind: 'within'; frames: number; condition: Condition });  // Condition: any check of the machine's state

export function bootToReady(machine: Machine): Uint8Array;     // cold start to READY., returns the snapshot
export class ProgramRunner {
  constructor(machine: Machine, boot?: Uint8Array);              // boots now (~0.5 s) unless given a snapshot
  run(prg: Uint8Array, options: RunOptions, hooks?: RunHooks): RunRecord;
}
export interface RunRecord {
  outcome: 'returned' | 'timeout' | 'finished' | 'jam' | 'not-started';
  start: Uint8Array | null;          // 64 KB CPU view when the first instruction was about to run
  end: { memory: Uint8Array; cpu: CpuState };
  cycles: number;                    // first instruction to end
  executions: Map<number, number>;   // for RunHooks.count addresses
}
export function assembleProgram(files: Record<string, string>, main: string, entry: number): AssembleResult;
                                     // main behind a `10 SYS entry` stub; diagnostics keep main's lines
export function runChecks(runner: ProgramRunner, files: Record<string, string>, main: string,
                          checks: readonly CheckSpec[], options: RunOptions): CheckReport;
export interface CheckReport { program: AssembleResult; run: RunRecord | null; results: CheckResult[]; passed: boolean }
export interface CheckResult {
  id: string; title: string; kind: CheckKind;
  status: 'pass' | 'fail' | 'skipped';
  expected: string;                  // "$0400–$0427 == $51"
  detail: string;                    // "39 of 40 cells correct; $D800 (row 0, column 0) is $0E (light blue), expected $01 (white)"
}
export function describeCheck(check: CheckSpec): string;        // `expected`, before anything ran
```

Scripted runs (T-070, ADR-0018): a state check may carry `when: Timing` (`after` a frame, `every`
frame of a range, `by` some frame of a range), a `change` condition compares a byte with the frame
before, and `runChecks(..., runs?: ScriptedRun[])` runs the program once more per scripted run with
its `InputHold`s (joysticks, keys, bytes of memory: ADR-0025) applied at frame boundaries (`RunHooks.input`). Results of a
run's checks carry `run` (its title); `CheckReport.runs` has each run's record.

### Course (T-004)

Implemented in `src/course/`; file format in `docs/lesson-format.md`.

```ts
export interface Lesson {
  id: string; module: number; number: number; slug: string; title: string; dir: string;
  sections: { step: Step; markdown: string }[];                  // Step: recall | learn | predict | run | modify | make
  exercises: Partial<Record<'run' | 'modify' | 'make', Exercise>>;
  predictions: Prediction[];
  files: Record<string, string>;                                 // the lesson's .asm files
}
export interface Exercise { step; starter: string; solution: string; checks: CheckSpec[]; hints: Hint[]; run: RunOptions;
                            runs?: ScriptedRun[];              // T-070: scripted runs with input
                            files?: string[]; library?: string[]; solutionFiles?: Record<string, string> } // T-071
// files.ts (T-071, ADR-0019): starterFiles, libraryFiles, editableFiles, programFiles (what the
// assembler sees), solutionOthers, solutionProgramFiles, isFileName, withoutFile.
export interface Hint { text: string; check?: string; diagnostic?: DiagnosticCode }
export interface Prediction { id; question; answer: number; format: 'hex' | 'decimal'; measure: Measure; explain?: string }

export function loadCourse(): Lesson[];                          // all of content/, in order (import.meta.glob)
export function parseLesson(dir: string, files: Record<string, string>): Lesson;  // throws LessonError
export function checkExercise(runner, lesson, step, code?: string | Record<string, string>): CheckReport;
                                 // code: the starter file's text, or all the learner's editable files (T-071)
export function checkSolution(runner, lesson, step): CheckReport;
export function measurePredictions(runner, lesson, code?: string): { id: string; actual: number | null; problem?: string }[];
export function formatAnswer(prediction: Prediction, value: number): string;     // "$28" or "40"
export function hintsFor(exercise, results?, diagnostics?): Hint[];              // reveal order

// T-073 (ADR-0021): a project lesson has `project` (brief, export name, milestones); its file set
// is `exercises.make` and its brief the one section. parse-project.ts parses it; project.ts:
export interface Milestone { id; title; description; exercise: Exercise;  // its tests on the project's files
                             solution: Record<string, string>; frames: number }  // learner name → lesson file
export function checkMilestone(runner, lesson, id, code?): CheckReport;
export function checkMilestoneSolution(runner, lesson, solution: Milestone, tests: Milestone): CheckReport;
export function projectHarness(runner, lesson): string[];        // the content rules; [] = all good
export function currentMilestone(lesson, lp): number;           // first not passed
export function nextMilestoneToTest(lesson, current, tested): number | null;  // order of one run
// LessonUpdates: recordMilestoneRun, revealMilestoneHint, seeMilestoneSolution.
```

### Progress and the check service (T-007)

Progress shape and rules: `docs/progress-format.md` (ADR-0013). Checks in the browser: ADR-0012.

```ts
// progress.ts: plain JSON, changed only by pure functions
export interface Progress { version: 1; current: string | null; lessons: Record<string, LessonProgress> }
export type LessonUpdate = (lp: LessonProgress) => LessonProgress;
export function updateLesson(p: Progress, lesson: Lesson, f: LessonUpdate): Progress;
// LessonUpdates: goToStep, completeStep, setCode, setFiles (T-071), setGuess, lockPredictions,
// recordCheckRun, revealHint, seeSolution, setNotes. Queries: lessonProgress, exerciseStepFor, codeFor,
// filesFor (the learner's editable files, entry first), exerciseFiles (with the library, read-only),
// canComplete, lessonComplete, solutionUnlocked, nextHint, continueLesson, parseGuess.
export function parseProgress(data: unknown): Progress;     // validate + migrate; throws ProgressError
export function exportProgress(p: Progress): string; export function importProgress(text: string): Progress;

// store.ts
export interface KeyValueStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }
export class ProgressStore { constructor(storage: KeyValueStorage | null); get(); update(f); set(p); subscribe(l) }

// check-service.ts: what the check machine (a second web worker) answers
export function runCheckRequest(runner, lessons, req: CheckRequest): CheckResponse;
export interface CheckRequest { lesson: string; step: ExerciseStep; code: string | Record<string, string>; measure: boolean;
                                milestone?: string }   // T-073: run that milestone's tests (a project)
export interface CheckResponse { passed; results: CheckResult[]; diagnostics; prg; outcome; cycles; measured; ms;
                                 end: { memory; cpu; start } | null }   // end state of the check run (T-008)
export function assembleExercise(lesson, step, code): AssembleResult;  // what the visible run launches (code as in CheckRequest)
```

### Course map and review queue (T-009)

Scheduling rule: ADR-0015. All pure, in `src/course/`; the UI passes the clock in.

```ts
// modules.ts: the planned course, one place
export const MODULES: CourseModule[];      // modules 0-10 and the Pong milestone: title, summary, project
export const LANDMARKS: Landmark[];        // memory landmarks shown on the map: { address, name }
// Lesson.introduces: { instructions: Mnemonic[]; addresses: number[] }   (front matter `introduces`)

// review.ts: Leitner boxes, state in Progress.review
export function reviewSession(lessons, p: Progress, now: number, size = SESSION_SIZE): ReviewItem[];
export function dueItems(lessons, p, now): ReviewItem[];      // every due question, in session order
export function recordReview(p: Progress, key: string, correct: boolean, now: number): Progress;
export function nextDueDay(lessons, p, now): Day | null;
export interface ReviewItem { key: string; lesson: Lesson; question: Question; card?: CardState }

// map.ts: what the map shows
export function moduleViews(lessons, p): ModuleView[];        // status: done | current | started | ahead | unwritten
export function instructionCoverage(lessons, p, mnemonics): CoverageItem<Mnemonic>[];  // fluent | introduced | not-yet
export function landmarkCoverage(lessons, p): CoverageItem<Landmark>[];
export function slowSpots(lessons, p): { exercises: SlowExercise[]; questions: MissedQuestion[] };
```

### UI wiring (T-007)

- Routes: `#/` continues with the lesson opened last, `#/lesson/<id>` opens one, `#/map` is the
  course map (`src/ui/CourseMap.tsx`: modules, review queue, coverage, export and import),
  `#/review` a review session (`src/ui/ReviewPage.tsx`). The top bar's "Review due" pill shows the
  size of the next session and links to `#/review`.
- `src/ui/course/progressStore.ts` holds the app's `ProgressStore` (localStorage). The Workbench
  shows the exercise of the current step: the editor edits the learner's code for it, "Assemble &
  run" launches it on the visible machine (`MachineClient`, ADR-0009) and sends the same code to the
  check machine (`src/ui/course/checker.ts`, ADR-0012); the result updates the course pane and is
  recorded as an attempt. The editor shows the exercise's files as tabs (T-071): the learner's
  (`filesFor`, the entry first; add, rename and delete apart from the entry) and then the library's,
  read-only; the active tab is UI state, and the editor follows the CPU into the file it stops in.
  In a lesson with nothing to run (quiz only, e.g. 0.1) the editor is a
  scratchpad (`scratch.asm`, kept in progress) that assembles and runs without checks (T-021).
- The debugger (T-006, `src/ui/debugger/`, docs/debugger.md) works on the lesson exercise in the
  editor and on the visible machine only: Assemble & run tells the worker the program's source
  addresses and breakpoints (`prepareLaunch`) before `launch`. Breakpoints are kept per lesson
  exercise. Its trace goes to "Copy for AI chat" (T-019).
- The course pane (`src/ui/panes/CoursePane.tsx`) has the tabs Lesson (step bar, text, quiz
  questions (`src/ui/course/Quiz.tsx`), predictions, checks, hint ladder, Continue), Hints (all
  hints, the reference solution, "Copy for AI chat"; in a lesson with nothing to run only a note
  saying so) and Notes.
- No lesson can take the app down: the course pane renders each tab inside a `LessonBoundary`
  (`src/ui/course/LessonBoundary.tsx`), which shows what failed in place of the step while the step
  bar, the other tabs, the editor and the C64 keep working; the Workbench wraps the whole lesson in
  one more as a last resort. `src/ui/AllLessons.test.tsx` opens every lesson in `content/` and
  renders every step and tab, before and after answering.
- "Export <name>.prg" (T-072, `src/ui/export/`) in the top bar downloads the program as last
  assembled from the editor (`AssembleResult.prg`, the bytes "Assemble & run" launches: load
  address `$0801`, the `10 SYS <entry>` stub, the code) as a Blob, so `LOAD "NAME",8,1` and `RUN`
  start it on a real C64. The name is the lesson slug without its number (`prgFileName`). The top
  bar has a slot (`TopActionsSlot`) that the Workbench fills through a portal; while the source
  does not assemble the control is `aria-disabled` and its title says why (`prgExport`).

### Tools in the C64 pane (T-079)

The C64 pane is, top to bottom: the header (Speed, Keys), the screen, the transport (Run, Pause,
Step, the debugger's moves, Frame, Reset), the breakpoint condition, the status line (with the
paused note and "Show the beam" while paused), the registers and flags, a splitter, and then one tab
strip with the open tool under it. Everything above the tab strip stays visible whichever tool is
open. The tools are the Memory, Watch, Stack and Trace views and the game tools Raster, Sprites,
Characters and SID. Tabs wrap to a second row when the pane is narrow; none is hidden.
The open tab is remembered in localStorage (`workbench.machineTool`); a remembered tool that this
pane cannot show falls back to the first tab.

The Keys menu (T-066, `src/ui/machine/keyMode.ts`) is set by the open exercise's `keys` (for a
project, the one on `project:`, T-116; docs/lesson-format.md, "What the keys do"); the learner's
change is remembered per exercise in localStorage (`machine.keys`). In a joystick mode the menu is highlighted and a line under the
screen says which keys move which joystick and how to get the keyboard back. `Screen` turns key
events into `setJoystick(port, mask)` only while the canvas has focus and lets go on blur.

Room for the tool (T-095): the screen is 392 x 272 CSS px by default, one CSS pixel per C64 pixel,
so at 1440 x 900 and 1280 x 900 with the default pane widths the open tool is at least 280 px high
while paused (330 px with one row of tabs, 291 px with eight tabs in two rows). The splitter above
the tab strip ("Resize C64 screen", `src/ui/machine/screenSize.ts`) makes the screen larger, up to
the pane's width and as long as the tool keeps 120 px; it never makes it smaller than one device
pixel per C64 pixel (the canvas scales nearest-neighbour), snaps to widths where every C64 pixel is
a whole number of device pixels, and is remembered in localStorage (`workbench.screenWidth`).
Double-click restores the default. A tool that needs more room than that says so in its ticket.

A tool is one file under `src/ui/tools/` and one line in `TOOLS` (`src/ui/tools/index.ts`):

```ts
// src/ui/tools/kit.tsx
export interface MachineTool {
  id: string;                       // stable: remembered tab, DOM ids. Never rename.
  title: string;                    // the tab text and its accessible name
  Component: ComponentType<ToolProps>;
  needs?: {
    debugger?: boolean;             // shown only when the pane has a debugger
    memory?: readonly MemoryRange[];// read with every status while the tab is open
  };
}
export interface ToolProps {
  client: MachineClient | null;     // the visible C64; null while booting or failed
  status: MachineStatus | null;     // CPU, raster, and the watched memory (bytesAt)
  running: boolean;
  labels: Record<string, number>;   // the program's labels, for address inputs
  debug: DebuggerState | null;
}
export function useWatch(ranges: readonly MemoryRange[]): void;  // memory that depends on tool state
export function useToolState<T>(key: string, initial: T | (() => T)); // useState that outlives a closed tab
export function ToolBar(props: { children: ReactNode }): ReactNode;   // controls at the right of the strip

// src/ui/tools/index.ts
export const TOOLS: readonly MachineTool[] = [
  { id: 'memory', title: 'Memory', Component: MemoryTool },
  …
  { id: 'sprites', title: 'Sprites', Component: SpriteTool, needs: { memory: [VIC_SPRITES] } }, // T-074, say
];
```

How a tool gets machine data, and why a closed tool costs the worker nothing:

- Only the open tool is mounted (`ToolTabs`, `src/ui/tools/ToolTabs.tsx`). The pane sends the
  worker one `watch` command with its `needs.memory`, whatever it passes to `useWatch`, and the
  debugger's own ranges (`useDebugger().ranges`); the worker reads just those ranges with each
  status. Closing the tab unmounts the tool, which drops its ranges. A tool reads its bytes with
  `bytesAt(status, addr, length)` (`src/ui/machine/format.ts`), which returns null until a status
  with them has arrived, and also gives the changed/written marks.
- Statuses come about 10 times a second while the C64 runs and after every move while it is
  paused (T-023). That is enough for views of memory and registers.
- Data that the status does not carry (per-frame records such as raster writes, SID register
  writes, cycle counts by label) needs a new worker command in `src/runtime/protocol.ts` and
  `host.ts`. Make it opt-in: the tool's component turns the recording on in an effect and off in
  its cleanup, so the worker does the work only while the tab is open, and the tool asks for the
  data with a `client.call` (like `TraceView` does with `trace`) or a new status field that is
  empty while recording is off. Read-only commands must be added to `KEEPS_HISTORY` (`host.ts`).
- State the learner sets in a tool (an address, a selected sprite) goes in `useToolState` with
  a key prefixed by the tool's id, so it is kept when the tab closes; work they must not lose
  (drawings) goes in progress or localStorage.

Tools touch disjoint files apart from one line each in `TOOLS`.

`node scripts/measure-speed.mjs` (after a build) runs Breakout with each tab open in turn and fails
when one brings the C64 below 99 % of its speed.

**The first real tool: the sprite editor (T-074), as a pattern for the next ones.**
`src/ui/tools/sprites/`: `model.ts` (pure: the data, its edits, the 64tass source it generates and
reading what the machine has; tested in Node against the assembler, the real 64tass and the
emulator's frame in `model.test.ts`) and `SpriteTool.tsx` (the component; `SpriteTool.test.tsx`
in jsdom with a fake status). What the next tool author needs to know:

- Room: the tool area is 496 px wide and at least 280 px high (330 with one row of tabs). Put a
  tool's own view switch inside its panel, not in `ToolBar`: with three buttons in the strip the
  five tabs already wrapped to a second row while the tool was open, so the strip jumped.
  `ToolBar` suits one small control (Memory's address). Give each view's controls a fixed place
  and check in the browser smoke that nothing scrolls (`scripts/smoke-sprites.mjs`, `fits`).
- Memory that depends on memory (registers → addresses → data): watch the fixed ranges with
  `useWatch`, and read the rest with a command after each status, one call at a time (a status
  that arrives during a read starts one more when it ends). The sprite editor's live view
  (`readSpriteMemory` in `sprites/model.ts`, T-121) watches $D000-$D02E and $DD00-$DD02 and reads
  the pointers and then the data with `readVic`. A test or smoke check must wait for the read.
  Ask for nothing in views that do not show the machine (the sprite editor's Draw and Bytes
  views watch nothing).
- `m.read` (what the worker watches) is the CPU's view, without side effects. Where the VIC-II
  sees something else (the character ROM at $1000-$1FFF in banks 0 and 2, RAM under I/O and the
  ROMs) a view of what the screen shows reads with the `readVic` command (T-075:
  `Machine.readVic`, RAM plus the character ROM at $1000 and $9000, as chips' `mem_vic` maps
  it), as both live views do, and says so where the learner's bytes are not what they see (the
  sprite editor's "ROM" mark).
- The C64's 16 colours as CSS: `C64_COLOURS` in `shared/colours.ts`, checked against the
  emulator's `palette()`.
- Insert text at the editor's cursor: `insertAtCursor(text)` (`src/ui/editor/insert.ts`) returns
  `'inserted'`, `'read-only'` (a library file is open) or `'no-editor'`; the editor registers
  itself. Text goes in as whole lines and is selected.
- The learner's work: an optional field of progress (`sprites`, `src/course/progress.ts`, a block
  of its own at the end of the file), so export and import carry it. Write it with
  `progressStore.update` (synchronous), read it with `useProgress`.
- Adding a tab changes the tab list `scripts/smoke-tools.mjs` and `ToolTabs.test.tsx` expect.

The Raster tool (T-076, docs/raster.md) is the first that needs per-frame data: `recordFrames`
turns the core's per-cycle recording on with a map of the program while its tab is open, the
status carries `frameSerial`, and the tool fetches each new frame with `lastFrame`. Its styles
are in its own `RasterTool.css`, imported by the component.

**Shared by the drawing tools (T-075), `src/ui/tools/shared/`.** The character-set editor
(`src/ui/tools/charset/`, the "Characters" tab) is built from the sprite editor's parts, moved here:
`bits.ts` (pixels of a picture stored as the VIC-II reads it: rows of bytes, bit pairs in
multicolour; edits and one-pixel shifts that wrap), `source.ts` (number formats, labels from the
learner's names, `assemblePasted` for text pasted back in), `vic.ts` (`VIC_REGS`, `CIA2_PORTS`,
the bank from `$DD00`, where the VIC-II sees the character ROM), `colours.ts`, `PixelGrid.tsx`
(the grid with click, drag, right-button erase and the keyboard cursor, plus the edit buttons),
`parts.tsx` (the view switch, the drawing picker, the pens with preview colours, copy and insert
at the cursor) and `useDrawingList.ts` (a list of drawings in progress with Undo). The character
set's own parts: `charset/model.ts` (the 8 bytes of a character, the source of a set of edited
characters, reading it back, the set's address from `$D018` and the bank) and `CharsetTool.tsx`.
Its sets are `Progress.charsets` (docs/progress-format.md). Its Draw and Bytes views watch
nothing; the character ROM a new character starts from is read once with `readVic` ($1000,
4 KB) and kept; "In the C64" watches `$D000-$D02E` and `$DD00-$DD02` and reads the 2 KB the
VIC-II uses with `readVic` after each status, one call at a time.

The SID tool (T-077, `src/ui/tools/sid/`): the SID's registers are write-only for the CPU, so
`Machine.sid()` rebuilds them from the emulated chip (always available, also on the check machine)
and `Machine.recordSid(on)` logs every store to the SID with its frame, beam position and
instruction (in the core, opt-in like frame recording; the tab turns it on while open). The status
carries `sidSerial` (null while off) and the tab fetches `sid` with each status. `src/emulator/sid.ts` holds
the register meanings, the PAL frequency formula and the envelope table with their references;
`SidTool.css` its styles. The Sound control took the place of the header's "PAL · 50 Hz" pill so
that the header stays one row at 1440 and 1280 px.

### Copy for AI chat (T-008)

ADR-0001. `src/course/ai-export.ts` builds the Markdown; `src/ui/course/CopyForAi.tsx` is the
button in the Hints tab of every lesson with something to run, not in a quiz-only lesson such as
0.1 (options "Hints only" / "Just tell me", a trace checkbox shown only when a trace is passed in)
and puts it on the clipboard, or shows it for copying by hand when the browser refuses. Snapshots of the text: `src/course/__snapshots__/ai-export/`.

```ts
export function aiChatExport(input: AiExportInput): string;     // pure, no DOM
export interface AiExportInput {
  mode: 'hints' | 'answer';
  lesson?: { id; title; stepTitle; task; checks: CheckSpec[]; revealedHints: string[] } | null; // null: free workbench
  files: Record<string, string>; main: string; program: AssembleResult; startedWith: string; // 'RUN' | 'SYS 49152'
  results?: { results: CheckResult[]; outcome?; cycles?; stale?: 'changed' | 'unknown' | null } | null;
  machine?: { when: string; cpu: CpuState; memory: Uint8Array /* 64 KB */; start?: Uint8Array | null } | null;
  trace?: TraceEntry[] | null;      // the debugger's (T-006): { pc, instruction, a, x, y, flags, source? }, oldest first
}
export function exerciseExportInput(args: ExerciseExportArgs): AiExportInput;  // from lesson, step, code, progress, CheckResponse
```

What goes in: the task text of the current step, every file the program is assembled from (never
the reference solution), assembler messages with the source line, each check with its pass/fail
message, the hints already revealed (never the others), registers and flags, and only the memory
the failing `memory`/`unchanged` checks look at (at most 3 rows per check, 9 in all). The machine
state is the check run's end state, or the visible C64's when the learner paused it inside their
program. Results of code that has changed since are marked, and their machine state left out.
