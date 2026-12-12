---
id: T-012
title: Close or fence off the known emulator accuracy gaps
status: todo
depends: [T-002]
decisions: [ADR-0004, ADR-0008]
---
## Goal
Wrong code should fail as on a real PAL C64. ADR-0008 lists places where the chips core differs.
Fix the ones a learner can plausibly hit, and make sure no lesson depends on the others.

## Scope
- Colour RAM ($D800-$DBFF): the CPU reads back the full stored byte. On hardware only the low
  nibble is stored and the upper nibble is open bus, so `lda $d800 / cmp #5` behaves differently.
  Decide (with a cited reference) what upper bits to return, and fix it in `tools/emulator/c64wasm.c`
  or upstream.
- CIA time-of-day clock ($DC08-$DC0B, $DD08-$DD0B) and serial port are not emulated. Either
  implement them or note in the lesson-writing guide that lessons must not use them.
- VIC-II edge cases chips fails in the VICE test suite (side border opening, exact horizontal
  offset of mid-line colour splits, some DMA-delay tests): add a lesson-writing rule, and consider
  sending fixes upstream.

## Acceptance
- A test per fixed gap, verified against a cited reference.
- The lesson-writing guide (or lesson format docs) lists the remaining gaps.

## Log
