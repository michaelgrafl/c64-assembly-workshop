---
id: ADR-0009
title: One C64 in a web worker behind a message protocol; programs start from a boot snapshot via the keyboard buffer
status: proposed
date: 2026-12-12
decided-by: T-005 (proposal)
---
## Context
The emulator is synchronous (`Machine`, ADR-0008). Running it on the UI thread would make the editor
stutter. The workbench, the debugger (T-006) and the check engine (T-004) all need to drive the same
machine in the browser. "Assemble & run" must be fast and give the same result every time, and the
learner should see the program start the way it would on a real C64 (the mockups show `SYS 2064`
under `READY.`).

## Decision
- The app runs one `Machine` in one dedicated web worker (`src/runtime/worker.ts`). Everything talks
  to it through `MachineClient` and the request/response protocol in `src/runtime/protocol.ts`
  (docs/runtime.md). The protocol is machine-level (run, pause, step, read, write, snapshot,
  restore, …), not UI-level. New needs extend the protocol; nobody creates a second machine for the
  same workbench.
- Every status message carries the CPU state and the watched memory read at the same instant; views
  show only that, so registers and memory always agree with each other and the machine.
- At start the worker boots the C64 to `READY.` once and keeps a snapshot. "Assemble & run"
  restores it, loads the PRG with `loadPrg`, and puts `SYS <start>` (or `RUN` for a program at
  `$0801`) into the KERNAL keyboard buffer, so BASIC starts the program.

## Consequences
- Runs are repeatable: same source, same machine state.
- A program's start is visible on screen and it returns to `READY.` with `rts`, as on hardware.
- The check engine can reproduce a learner's run exactly with `bootToReady` + `launch` on a Node
  `Machine`.
- Commands are limited to the 10-byte keyboard buffer (`SYS 65535` + RETURN fits).

## Alternatives considered
- Machine on the main thread: simplest, but it takes about a third of a core at 100% speed on the
  development laptop, and running many frames flat out (checks, step frame at high speed) would
  freeze the editor.
- Typing `SYS 2064` with `typeText`: real key presses, but 4 frames per key (0.7 s per launch).
- Setting the PC to the entry directly: instant, but the program would not run as a BASIC `SYS`, its
  `rts` would return to wherever the interrupted code was, and nothing shows how it started.
- Cold boot per run: 114 frames (2.3 s of emulated time, about 0.7 s of real time) before every run.
