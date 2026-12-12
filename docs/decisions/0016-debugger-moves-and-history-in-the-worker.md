---
id: ADR-0016
title: Debugger moves, step back and trace live in the worker; history is reverse snapshot diffs
status: proposed
date: 2026-12-12
decided-by: T-006 (proposal)
---
## Context
The debugger (T-006) needs Step, Over (a `jsr` run to its return), "run to my code", Back, and an
execution trace, and it must show exactly the machine's state. The machine is in a web worker
(ADR-0009), every round trip costs a status and a 426 KB frame, and the core runs about 3x real
time on the development laptop. A snapshot is 255,984 bytes. A step that lands where the KERNAL's
interrupt is taken stops at the interrupted address, and the next step enters the handler; and a
VIC-II stall can make `step()` return without executing anything.

## Decision
- The debugger's machine side is `Debugger` in `src/runtime/debug.ts`, owned by `MachineHost`. The
  UI asks for whole moves (`stepInto`, `stepOver`, `runToSource`, `stepBack`, `trace`); it never
  loops over single steps across the worker boundary.
- Moves execute one instruction at a time with `Machine.step()` and check their goal after each.
  The Machine's own breakpoints are not used during a move. Up to 3 frames' worth of cycles run at
  once; a move that needs longer continues from the host's real-time tick until its goal, a
  breakpoint, or Pause.
- Step runs an interrupt taken on the way in one go (unless it reaches a breakpoint or a source
  line). Interrupts are recognised from the stack (SP − 3, pushed address = previous PC).
- Step back keeps, per move, a reverse diff of the snapshot (the bytes the move changed) plus one
  full snapshot of the newest state; Back patches and restores it. At most 1000 moves / 16 MB.
  Any command not listed in `KEEPS_HISTORY` clears the history, so new commands are safe by default.
- Every status carries `debug` (the bytes at the PC, moves available to undo, the running goal, a
  trace version, the last move), read in the same instant as the CPU.

## Consequences
- One click is one request; Over a long subroutine costs no round trips.
- Back restores the machine byte for byte; history is cheap (about 30 bytes per instruction step).
- Back cannot cross Run, Assemble & run, Reset, typing or memory writes; the UI says so.
- A move runs at about 85% of the core's free-running speed, and the last 256 executed
  instructions of every move are traced.
- Commands that do not change the machine must be added to `KEEPS_HISTORY`, or they will clear the
  learner's step-back history.

## Alternatives considered
- A ring of full snapshots: 256 KB per step, so only about 60 steps in 16 MB.
- Periodic snapshots plus re-execution: smaller, but replay must reproduce input (keys, joystick)
  exactly, and going back one step costs re-running up to the snapshot interval.
- Step over via temporary Machine breakpoints and `runFrames`: faster per cycle, but no trace,
  breakpoint juggling with the learner's own, and the VIC-II stall double stop.
- Driving single steps from the UI thread: one round trip (and a frame) per instruction.
