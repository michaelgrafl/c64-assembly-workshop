---
id: T-083
title: Write module 6: sprites and a bouncing ball
status: in-progress
depends: [T-082, T-074]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 6: sprites, the 9th X bit, velocity. Project: a bouncing ball.

## Scope

About 4 lessons: switching a sprite on (pointer, enable, colour, sprite data from the sprite
  editor); position and the 9th X bit (`$D010`), the visible coordinate range; velocity as signed
  bytes, adding it each frame, 16-bit X; project: a ball that bounces off all four edges.
  Add the check kinds needed (sprite position, enabled, colour; "over frames F to G the sprite
  moved by dx, dy").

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

- As T-080, for modules 0 to 6.

## Log
