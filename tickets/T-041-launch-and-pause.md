---
id: T-041
title: Assemble and stop at the program's first instruction (or at its return)
status: todo
depends: [T-006]
decisions: [ADR-0016]
---
## Goal
Stepping through a lesson program needs no knowledge of where to put a breakpoint, and the
register boxes can show what a program left behind without one.

## Scope
Found in T-030 and T-031, checked in Chromium:

- "Assemble & run, then Step" (what the lessons used to say) pauses in the KERNAL ROM (`$E5D4`,
  BASIC's input loop): the program returned within a frame. "Run to my code" is offered there but
  runs forever ("running until the CPU reaches your code"), because BASIC is waiting for input.
- After a plain Assemble & run the register boxes show BASIC's values, not the program's.

The lessons now teach "click the line number of the first instruction (or `rts`), then
Assemble & run", which works but is one more thing for a beginner to learn before the first Step.
A learner would benefit from:

- an "Assemble & step" (or a "pause at start" toggle) that launches the program and stops at the
  first instruction at `entry`, with that line highlighted;
- optionally "pause when it returns": stop on the program's final `rts` (the check machine already
  knows the return address SYS pushed);
- "Run to my code" not offered, or explained, when the program has already returned and nothing
  will reach it again.

If this lands, lessons 0.2 and 1.1 (Run) can be simplified; the other lessons' "put a breakpoint
on …" instructions stay valid.

## Acceptance
- From a fresh lesson, one button press starts the program paused on its first line. Checked in the
  browser smoke test. Lessons 0.2 and 1.1 updated to use it.

## Log
