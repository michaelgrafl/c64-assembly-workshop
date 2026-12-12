---
id: T-006
title: Add the debugger: breakpoints, line highlight, step back
status: done
depends: [T-005]
decisions: [ADR-0009, ADR-0016]
---
## Goal
Source-level debugging as in `design/screenshots/2-debug-tutor.png`.

## Scope
Breakpoints from the editor gutter, current-line highlight via `addressToLine`, step over, step back
(snapshot ring buffer), an execution trace, per-line cycle counts, a "paused here" inline note
describing the pending instruction.

## Acceptance
Stepping the 2.4 program stops on `bne` with X = 0 and Z set; step back restores the previous state.

## Log

### 2026-12-12 (implementation agent)

Done:
- Machine side in the worker, `src/runtime/debug.ts` (ADR-0016, proposed; docs/debugger.md):
  moves `stepInto` / `stepOver` / `runToSource` execute one instruction at a time and check their
  goal; up to 3 frames of cycles at once, then real time (Pause stops it). Step runs interrupts in
  one go (recognised from the stack); Over runs a `jsr` until PC = return address and SP is back.
  Step back: per-move reverse diff of the 256 KB snapshot (≈30 bytes per step), max 1000 moves /
  16 MB, cleared by Run, Assemble & run, Reset, typing, joystick, memory writes (any command not in
  `KEEPS_HISTORY`). Trace of the last 256 instructions with registers and measured cycles.
- Protocol (additive): `setSource`, `stepInto`, `stepOver`, `runToSource`, `stepBack`, `trace`;
  status `debug`; `step` and `stepFrame` are undoable; `step` skips VIC-II stall stops.
- UI, `src/ui/debugger/`: breakpoint gutter (click line number or F9; faded when the line has no
  code; persisted), paused-line highlight, "paused here" note (what changed, what the instruction
  will do), cycles column, off-source bar with "Run to my code", stale-code bar, Over / Back (n) /
  Frame buttons, last-move cycles, Trace tab.
- Cycle table checked against the emulator for all 151 opcodes, with and without page crossing,
  branches taken / not taken / across a page (`cycles.test.ts`). Note predictions checked against
  the emulator instruction by instruction (`explain.test.ts`, incl. the NMOS `jmp ($xxFF)` wrap).

Verified: `npm test` (514 passed, 125 skipped), `npm run build`, `lint`, `typecheck`, `format:check`,
`npm run test:browser` (all checks pass, incl. the new debugger part in
`scripts/smoke-debugger.mjs`: breakpoint on `bne colour`, Run 38 times, Step to bne with X = $00
and Z set, note "Z = 1 → the branch is not taken", Step to rts, Back restores CPU and colour RAM
exactly, Back to the stop and then disabled, trace, Step out of the program into ROM, Run to my
code + Pause). Screenshot: `docs/progress/T-006-debugger.png`.

Found and worked around: a VIC-II stall during an opcode fetch makes `Machine.step()` return after
1 cycle without executing, and makes a breakpoint fire twice (measured). Core fix: T-016.

Open: T-016 (core fix for the above), T-022 (paused picture is mid-frame: the 2.4 screenshot does
not show the balls yet), T-023 (`smoke-browser.mjs --dev` times out, also before T-006). The note
does not compute `adc`/`sbc` in decimal mode. No keyboard shortcuts for Step/Over (F-keys may go
to the C64 with T-014).

### 2026-12-12 (integration agent: merged with main after T-007, T-008, T-009, T-014, T-015)

Done:
- Merged `t3/implement-debugger-workbench` into a branch from main. The debugger now lives in the
  lesson Workbench (`LessonPanes`): it acts on the visible machine only; Assemble & run calls
  `prepareLaunch` before `launch` while the check machine runs the same program separately.
- Lesson programs run with RUN behind the BASIC stub: the paused line, the note and "Run to my
  code" ignore addresses of `(basic stub)` (only the learner's files count). Breakpoints are kept
  per lesson exercise (`debugger.breakpoints`, keyed "2.4/make"), since lessons reuse file names.
- Keyboard commands from T-014 (`keyDown`, `keyUp`, `releaseKeys`) deliberately end the step-back
  history (held keys are machine state in the snapshot); the screen sends `releaseKeys` on blur only
  if it sent keys, so clicking Step after typing on the C64 screen does not end it needlessly.
  Measured: a `releaseKeys` with nothing held still changes snapshot bytes. Snapshot version 2 needs
  nothing: Back diffs whole snapshots (fixed size). After Back, nothing shows as stored to
  (restore clears `written`); the bytes Back put back show as changed without a store.
- T-019 done here: the trace goes to Copy for AI chat (`aiTraceEntries`), with a snapshot test.
- Renumbered: ADR-0011 (debugger) → ADR-0016; this branch's T-016 merged into main's T-016 (Log);
  T-017 → T-022, T-018 → T-023.

Verified: `npm test` (818 passed, 125 skipped, 2 failed: the known `App.test.tsx` lesson-0.1
crash, T-021), `npm run build`, `lint`, `typecheck`, `format:check`. New tests: keyboard input
ends the history; lesson 2.4 behind its stub launched with RUN, breakpoint on `bne colour`, steps
to X = 0 with Z set, Back restores the snapshot exactly and shows no stored-to bytes
(`debug.test.ts`); the trace in the export (`aiTrace.test.ts`). Browser: `smoke-browser.mjs
--debugger-only` passes on lesson 2.4 Make (breakpoint, Run to X = 1, Step to bne with X = $00 and
Z set, note, Back restores CPU and colour RAM, checks and a hint on the same page, Copy for AI chat
with the paused state and trace, Step into ROM, Run to my code). `--map-only` passes. The full run
stops at its first step on the 0.1 crash; with a temporary copy that opens `#/lesson/2.3` instead,
all 95 checks pass. Screenshot: `docs/progress/T-006-integrated.png`.

Open: T-016, T-022, T-023 as before. The smoke's first page still opens `#/` (fails until T-021).


### 2026-12-12 orchestrator
Integration branch merged to main after T-021 and T-016 (six small conflicts resolved by hand; the trace is passed through `HintsTab` to the Copy button). One debugger test asserted the stall bug that T-016 fixed; it now asserts the opposite. On main: all tests pass, lint, typecheck, format check, build pass. Done.
