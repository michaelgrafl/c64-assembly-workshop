---
id: T-087
title: Write module 9: sound
status: todo
depends: [T-086, T-077]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 9: SID voices, ADSR, a small effects driver. Project: bounce and break sounds.

## Scope

About 3 lessons: one voice (frequency, waveform, gate, volume), a note table for PAL; ADSR and
  what the gate bit does, why a sound has to be switched off; a small effects driver called once
  a frame (a table of effects, one voice each). Project: bounce and break sounds added to the
  module 8 program. Checks on tracked SID writes (add the check kind). The text uses the SID view.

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

- As T-080, for modules 0 to 9.

## Log
