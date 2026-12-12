---
id: ADR-0012
title: In the app, checks run on a second C64 in a second web worker
status: accepted
date: 2026-12-12
decided-by: T-007 (proposal)
---
## Context
ADR-0011 requires checks to run on a machine of their own: every check run restores the boot
snapshot, which would wipe out what the learner is watching. ADR-0009 says the app runs one
`Machine` in one worker and that nobody creates a second machine for the same workbench; it was
written before the check engine existed, with the debugger and the workbench in mind.
`docs/lesson-format.md` suggested a second machine inside the same worker.

A check run is synchronous emulation: about 10–30 ms for the sample lessons, but a program that
runs into its time limit costs the full frame budget (50 frames, about 230 ms). The learner must
also see exactly the program the checks judged.

## Decision
- The app starts a second web worker, the *check machine* (`src/ui/course/checkWorker.ts`, client
  `checker.ts`). It owns one `Machine` and one `ProgramRunner` and answers `CheckRequest`s with
  `CheckResponse`s (`src/course/check-service.ts`: results, the learner's diagnostics, the PRG,
  prediction measurements, the time taken). It is never shown and has no other commands.
- ADR-0009 still holds for the machine the learner sees: the workbench, the debugger and every view
  talk only to that one, through `MachineClient`.
- Both machines boot and launch with the same code (`bootToReady`, `launch` in
  `src/runtime/launch.ts`; `src/checks/runner.ts` uses them), so their boot snapshots are
  byte-identical and both start a program by queueing `RUN` behind its `10 SYS <entry>` stub
  (`src/checks/same-start.test.ts`).
- "Assemble & run" assembles the learner's code with `assembleExercise` (the same files, stub and
  entry as `checkExercise`), launches it on the visible machine and sends the same code to the check
  machine. The UI compares the PRG the checks ran with the one it launched and says so if they ever
  differ.

## Consequences
- Checks never pause, slow or change the visible C64, even when a program times out.
- Two wasm instances and two boots at start-up (in parallel, about 0.5 s each).
- Results arrive asynchronously, a few tens of milliseconds after the run starts (measured in
  headless Chromium on the development laptop: median 15 ms, max 32 ms per check run).
- The visible run now starts lesson programs with `RUN` (the stub's `SYS 2064` is not echoed on the
  screen as in the mockups).

## Alternatives considered
- A second `Machine` in the visible machine's worker: one worker fewer, but a check run would block
  that worker's 50 Hz pacing and every debugger command for its duration.
- Running checks on the visible machine and restoring its state afterwards: the learner would see
  the screen jump, and a check run during a debugging session would lose breakpoints' context.
- Checks on the main thread: blocks the editor for the length of each run.
