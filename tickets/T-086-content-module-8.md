---
id: T-086
title: Write module 8: collisions, bricks, custom characters, states
status: todo
depends: [T-085, T-075]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 8: collisions, brick maps, custom characters, state machines. Project: the ball breaks bricks.

## Scope

About 4 lessons: from sprite coordinates to a screen cell (divide by 8, the offsets of the
  visible area, the 9th bit: the bug in mockup 4), reading the cell and reflecting; a brick map
  and drawing it from a table; a custom character set (`$D018`, copying or defining, the
  character-set editor); a game state machine (title, playing, lost a life, game over) with a
  jump table. Project: ball and paddle from Pong, bricks that disappear when hit. Say why the
  course looks the cell up instead of using the sprite collision registers (and show those
  briefly).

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

- As T-080, for modules 0 to 8.

## Log
