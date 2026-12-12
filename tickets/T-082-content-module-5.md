---
id: T-082
title: Write module 5: time and input, a paddle at 50 Hz
status: in-progress
depends: [T-081, T-070]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 5: the frame loop, waiting for the raster, joystick and keyboard. Project: a paddle moving at 50 Hz.

## Scope

About 4 lessons: a program that does not return and a frame loop that waits on `$D012` (why
  without it the paddle moves thousands of times a second); the joystick on `$DC00` (port 2),
  active-low bits; the keyboard (KERNAL `GETIN` or the matrix: decide and say why); project: a
  paddle (characters) that moves with the joystick, stops at the walls, one step per frame.
  Checks use T-070's scripted input. The lesson text tells the learner how to use the joystick
  in the app (which keys). Use the raster view / frame budget (T-076) in the text if it is merged
  when you start; otherwise note where it should be mentioned.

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

- As T-080, for modules 0 to 5; the walk plays the joystick lessons.

## Log
