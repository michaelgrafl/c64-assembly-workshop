---
id: T-040
title: Stop on a late pass of a loop without pressing Run dozens of times
status: todo
depends: [T-006]
decisions: [ADR-0016]
---
## Goal
A learner can look at the last pass of a 40-pass loop (or pass 26 of 26) in a few clicks.

## Scope
Found in T-030. Lessons 2.2 (Make), 2.3 (Run) and 2.4 (Make) are about what happens on a loop's
last pass. Today a breakpoint stops on every pass, so reaching the last pass of `row.asm` (2.3)
takes 39 presses of ▶, and Back cannot help: it cannot undo the Assemble & run or Run that led to
the stop. The lessons work around it (a breakpoint on `rts` shows the state after the loop; a
breakpoint inside the loop shows the first pass, "and every pass is the same"), but a learner who
wants to see the last pass itself has no good way.

Options, to choose from in an ADR or the ticket:
- A breakpoint condition (e.g. "X = $27"), or a hit count ("stop on the 40th time").
- Back works after a run that stopped at a breakpoint (the run recorded as one move, or a
  snapshot kept at each breakpoint stop), so "breakpoint on `rts`, then Back" reaches the last pass.

## Acceptance
- In lesson 2.3's Run step, a learner can stop with X = `$27` at `sta $0400,x` in at most three
  actions after setting the breakpoint. Checked in the browser smoke test.

## Log
