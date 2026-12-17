---
id: ADR-0025
title: A scripted run can set bytes of memory at a frame
status: accepted
date: 2026-12-17
---

## Context

The capstone (T-088) is judged by tests that may last 300 frames per milestone. A ball needs about
100 frames for one round trip, and clearing a wall takes about 3000. Testing "the second level
begins when the last brick is gone" or "999 and one more brick" by playing is not possible.

## Decision

An entry of a scripted run's `input` may have `set: { $c012: 200, … }`. The bytes are stored once,
at the start of the named frame, where a hold of that frame would begin. A run's title says what is
set, and the addresses come from the memory map in the project's brief.

## Consequences

- Projects can test rare situations in 20 to 50 frames.
- The program under test must use the brief's addresses. The brief says so.
- A test can create a state the game never reaches by itself (one brick counted, forty drawn).
  Whoever writes a test has to think about what a correct program then does.
- Lessons do not need it. Additive: existing content and progress are unchanged.

## Alternatives

- Longer budgets: slow tests after every "Assemble & run".
- Smaller levels only for the tests: the learner's level tables are part of the task.
