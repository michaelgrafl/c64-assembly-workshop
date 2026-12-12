---
id: T-085
title: Write module 7: interrupts, score panel plus playfield
status: todo
depends: [T-084, T-060, T-076]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 7: IRQs and raster interrupts. Project: a score panel above the playfield.

## Scope

About 3 lessons: what an interrupt is, the KERNAL's IRQ, `sei`/`cli`, the vector at `$0314`,
  hooking it and chaining to `$EA31`; a raster interrupt (`$D012`, `$D011` bit 7, `$D01A`,
  acknowledging in `$D019`, switching off the CIA timer interrupt); project: two colour zones, a
  score panel and a playfield, with the game logic in the interrupt as the frame tick. Teach
  debugging an interrupt handler with the app's debugger (T-060) and the raster view.
  Mind T-012: don't depend on the exact horizontal position of a mid-line colour change.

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

- As T-080, for modules 0 to 7.

## Log
