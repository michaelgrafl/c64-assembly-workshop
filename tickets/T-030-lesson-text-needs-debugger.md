---
id: T-030
title: Lesson text that needs the debugger before it exists
status: in-progress
depends: [T-006]
decisions: [ADR-0003]
---
## Goal
No lesson asks the learner to do something the app cannot do.

## Scope
Found while walking modules 0–2 in the browser (T-021). These lines ask for breakpoints, the
debugger, or stepping through the learner's program. Today there is no way to set a breakpoint,
and "Assemble & run" lets the program run freely: it returns to BASIC within a frame, so Step
then steps through BASIC, not the learner's code.

- 1.1 Learn ("step through the program with **Step**"), 1.2 Learn ("with the debugger") and the
  1.2 Make hint, 2.1 Learn, 2.2 Learn and the 2.2 Make hint ("Put a breakpoint on `bcc loop`"),
  2.3 Learn/Modify ("step through the last pass": 39 Steps even with T-006), 2.4 Learn and Make
  ("The debugger will help"), 2.5 Learn.

When T-006 lands, check that each instruction works with the real debugger (e.g. "breakpoint on
`cpx`, run to the last pass" instead of stepping 39 times). Until then, or if T-006 slips, reword
them to use the memory view and the check messages.

## Log
