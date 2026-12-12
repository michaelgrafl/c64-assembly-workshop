---
id: T-015
title: Highlight memory writes, not only changed values
status: todo
depends: [T-005]
decisions: [ADR-0008]
---
## Goal
The memory view highlights every byte the program stored to, even when it stored the value that
was already there.

## Scope
- T-005 highlights bytes whose value differs from the moment the last run or step began (the host
  compares with a 64 KB copy). A store of an equal value is invisible, which can mislead a learner
  ("my `sta` did nothing").
- Add write tracking to the core (a 64 KB dirty map set on CPU writes, cleared on demand), expose it
  on `Machine`, carry it in the status `changed` mask, and keep the value-change highlight as a
  second style if it is still useful.

## Acceptance
- Storing `$20` into a screen cell that holds `$20` is highlighted after the run.
- Test in Node and checked in the browser smoke test.

## Log
