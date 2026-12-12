---
id: T-080
title: Write module 3: arithmetic, and the score counter
status: todo
depends: [T-010, T-040, T-041]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 3 of the curriculum, complete and verified: carry, 16-bit maths, BCD, shifts and masks. Project: a score counter.

## Scope

About 4 lessons, for example: `clc`/`adc` and `sec`/`sbc` with the carry; 16-bit add and
  subtract, low byte first; `and` `ora` `eor`, `asl` `lsr` `rol` `ror`, masks and multiplying by
  2, 8, 40; decimal mode (`sed` `cld`) and printing a BCD score. Project: a 6-digit score on the
  screen that a subroutine-free program adds to (subroutines come in module 4).
  Include at least one debugging exercise (a forgotten `clc` is the classic).

Rules for every content ticket (T-010 is the model; read `content/README.md` and
`docs/lesson-format.md`):

- Extend the outline table in `content/README.md` first: per lesson, what is new. A lesson may use
  only what it or an earlier lesson introduces.
- Every lesson follows the loop Recall, Learn, Predict, Run, Modify, Make, with predictions, checks,
  hints, a review bank and `introduces`. The content harness (`npm test`) must pass: every
  reference solution passes its checks, every starter fails, every prediction is measured.
- Every C64 fact in the text gets a test against the emulator (a `facts-module-N.test.ts`) or a
  cited reference.
- Try every UI instruction in the lesson text in the real app in Chromium, and extend
  `scripts/walk-lessons.mjs` if needed so the walk completes the new lessons with 0 notes.
- New check kinds are additive in `src/checks/` and documented in `docs/lesson-format.md`.

## Acceptance

- The content harness and the facts test pass; the lesson walk completes every lesson of
  modules 0 to 3 with 0 notes.
- `src/course/modules.ts`, the course map and the review queue show the new lessons.

## Log
