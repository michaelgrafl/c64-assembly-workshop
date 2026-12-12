---
id: T-031
title: Register predictions talk about the register boxes, which show BASIC's values
status: todo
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
