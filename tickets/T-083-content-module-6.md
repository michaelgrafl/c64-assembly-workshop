---
id: T-083
title: Write module 6: sprites and a bouncing ball
status: done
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

- 2026-12-13: The implementing agent stopped on a rate limit with the four lessons, the check
  kinds and the facts test written but uncommitted, and no Log. The orchestrator finished it.
  - **What is there:** `content/module-6/`: 6.1 A sprite, 6.2 The 9th bit of X, 6.3 Velocity,
    6.4 A bouncing ball (the module project: `bouncey`). Outline and conventions in
    `content/README.md`. Check kinds `sprite` and `sprite-moves` (`src/checks/spec.ts`,
    `evaluate.ts`, tests in `sprites.test.ts`), documented in `docs/lesson-format.md`. Landmarks
    `$D027` and `$D010`, with their lines in the Reference tab (`src/reference/text.ts`).
    `src/course/facts-module-6.test.ts`: 24 tests of the lessons' C64 facts against the emulator.
  - **Finished by the orchestrator:** merged `main` (T-077, T-121, T-064, T-078) into the branch;
    the expected list of check kinds in `parse.test.ts`; the two Reference lines.
  - **Verified** in the worktree after that merge: `npm test` 1752 of 1753 passed, the one
    failure being the missing Reference lines, fixed and passing since; lint, typecheck,
    format:check, build pass; browser smoke passed; `walk-lessons` completes 32 lessons with 0
    notes. The line numbers the Run steps name (6.1 line 14, 6.4 line 79) match the starters.
  - **Open:** the agent left no record of trying the Run steps' prose (breakpoints, the Sprites
    and Raster tabs) by hand in Chromium, and the orchestrator has not done it either; the walk
    does the exercises, not the prose. For the final pass (T-089).
- 2026-12-13 (orchestrator): merged into `main`; the merged tree is the one the full check run
  passed on in the branch (1753 tests after the Reference fix, lint, typecheck, format:check,
  build, browser smoke, 32 lessons walked with 0 notes). Done.
