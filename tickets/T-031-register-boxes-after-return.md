---
id: T-031
title: Register predictions talk about the register boxes, which show BASIC's values
status: done
depends: [T-006]
decisions: []
---
## Goal
What a lesson says the learner will see in the C64 pane is what they see.

## Scope
Found in the T-021 walk. 0.2 asks "What will the X box show after the run?" and its Run step
says "compare the register boxes with your predictions". After the program's `rts`, BASIC
keeps running, so the boxes show whatever BASIC left in A, X and Y. (The machine's values in
the predictions panel are measured correctly on the check machine.) 1.1, 2.2 and 2.4 also ask
register predictions.

Two options: word the lessons as "the machine's answer" (the predictions panel), or have the
visible run pause where the program returns (maybe part of T-006's debugger work). Decide and
note it in an ADR if it changes how runs work. Verify in the browser what the boxes show.

## Log

### 2026-12-12 (T-031, content agent)

Decision: no change to how runs work (so no ADR). The lessons use the debugger, which now exists:
a breakpoint on `rts` stops the visible C64 just before the program returns, and the register
boxes then show the program's values. The predictions panel keeps showing the machine's answer
measured on the check machine, as before.

Verified in Chromium against `npm run build` + `vite preview` (Playwright scripts outside the repo):

- After a plain Assemble & run of 0.2, the boxes show A=$00 X=$00 Y=$0A (BASIC waiting for input),
  as the ticket said. With a breakpoint on `rts` (line 7): "breakpoint at $0816", A=$05 X=$C8
  Y=$0F, `rts` highlighted. ▶ lets the program finish (and the boxes go back to BASIC's values).
- 2.4 Run, breakpoint on line 9 (`rts`): X=$00, Z set, as the predictions say. 2.6 Run, breakpoint
  on line 12: X=$C8.

Changed:

- 0.2: predictions ask what the X/Y box shows "when your program ends"; Run teaches the breakpoint
  on `rts` in two numbered steps, says why a plain run shows BASIC's values, and how to remove the
  breakpoint. This is the first debugger use in the course.
- 2.4 and 2.6 Run: one sentence each pointing to a breakpoint on `rts` to see the predicted
  register values. 1.1, 2.2 and 2.5 are covered by their Run steps (T-030), which stop inside the
  program.

Left open: nothing for the lessons. A launch mode that pauses where the program returns would make
this smoother; filed as part of T-041.

### 2026-12-12 orchestrator
Merged to main without conflicts. On main: 981 tests pass, lint, typecheck, format check pass, `npm run test:browser` passes and the lesson walk completes all 13 lessons with 0 notes. Done.
