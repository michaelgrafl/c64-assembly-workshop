---
id: ADR-0017
title: A late pass of a loop is reached with one register condition for all breakpoints
status: accepted
date: 2026-12-12
decided-by: T-040 (proposal)
---
## Context
Lessons 2.2 to 2.4 are about what happens on a loop's last pass. A breakpoint inside a loop stops
on every pass, so reaching pass 40 of lesson 2.3's `row.asm` took 39 presses of ▶, and Back cannot
help: it cannot cross the Run or Assemble & run that led to the stop (ADR-0016). T-040's acceptance:
in 2.3's Run step, stop with X = `$27` at `sta $0400,x` in at most three actions after setting the
breakpoint. The learner has just met breakpoints (lesson 1.1) and X (lesson 2.3 itself), so the
answer must be one small control with plain wording. The editor header has no room (T-024).

## Decision
- One field under the C64's transport buttons: **Stop at breakpoints only when** `[x = $27]`. It
  holds one condition for every breakpoint: a register (A, X or Y), a comparison (`=`, `<>`, `<`,
  `>`, `<=`, `>=`; `==` and `!=` are accepted too) and a number (`$27`, `39`, `%100111`) that fits
  in a byte. Empty means "stop every time", as before. A wrong entry is explained under the field
  and does not apply; the field is highlighted while a condition is set.
- The condition is UI state per exercise: it is emptied when the learner moves to another exercise
  and is not stored, so a forgotten condition cannot silently keep breakpoints from stopping later.
- It travels with the existing `setBreakpoints` command (`when?: BreakCondition | null`), which is
  already in `KEEPS_HISTORY`: setting it does not change the machine and does not clear Back's
  history (ADR-0016). No new worker command.
- The worker checks it in both places a learner's breakpoint can stop: in free running
  (`MachineHost.runFrame`: a Machine breakpoint whose condition is false is passed over and the frame
  goes on; the core fires a breakpoint once per execution, T-016) and in debugger moves
  (`Debugger.advance`). The registers are those before the instruction at the breakpoint executes.
- A stop at a breakpoint with a condition says so in the paused note: "Breakpoint, X = $27."
- Parsing, evaluating and formatting live in `src/runtime/condition.ts` (pure, shared).

Counted for T-040's acceptance: after the breakpoint on `sta $0400,x`, (1) click the field,
(2) type `x = $27`, (3) press Assemble & run. Checked in `scripts/smoke-debugger.mjs`.

## Consequences
- Any pass of any loop is one stop away, as long as a register tells the passes apart (true of
  every counting loop in modules 1 and 2). A loop counted in memory needs another breakpoint
  inside an `if`, or a future memory condition.
- With several breakpoints, all of them wait for the same condition. Lessons use one at a time.
- Stateless: no counter to keep in step with Back, snapshots or a new launch.
- Every breakpoint hit while the condition is false costs one return from `runFrames` in the worker
  (a lesson loop: at most a few hundred per frame, negligible).

## Alternatives considered
- **A hit count** ("stop on the 40th time"): the learner must count passes, which is the lesson's
  question, not its tool; and a counter is state the worker would have to reset on every launch and
  rewind on Back, which restores snapshots that do not contain it.
- **A condition per breakpoint** (right-click a breakpoint, or a breakpoint list): more general, but
  a popover or list is a second UI to learn, right-click is hard to find, and it takes at least
  four actions (open, type, confirm, run). Can be added later with this field as the default for
  breakpoints without their own.
- **Back across a run** (a snapshot at each breakpoint stop, or the run recorded as a move): with a
  breakpoint on `rts`, the last pass's `sta` is four Backs away (`bne`, `cpx`, `inx`, `sta`) plus
  the setup, so it misses "three actions"; and recording every instruction of a free run is what
  ADR-0016 avoids for speed.
- **A memory or expression language** (`$0400 = $51`, `x = $27 and a = 1`): more to explain to a
  beginner and to parse; not needed by any lesson yet.
