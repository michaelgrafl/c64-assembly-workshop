---
id: T-087
title: Write module 9: sound
status: done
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

- 2026-12-13 (orchestrator, done by the main session: delegation was rate-limited):
  - **Check kind:** `sid` in `src/checks/` (voice, frequency, pulse, waveform, gate, attack,
    decay, sustain, release, sounding, volume; with `after`/`every`/`by` and inside `within`),
    reading `Machine.sid()`; prediction measures `{ kind: sid, register }` and
    `{ kind: sid, envelope }`. Tests in `src/checks/sid.test.ts`; documented in
    `docs/lesson-format.md`, "SID checks". The ticket said "tracked SID writes": the check reads
    the registers as last written, not the write log, because the lessons' sounds last whole
    frames; a sound shorter than a frame would not be seen.
  - **Lessons:** 9.1 One voice, 9.2 The envelope (Make: a bug, the gate left on), 9.3 Sound
    effects (Make: the project, sounds in the 8.5 game). Library `wait.asm`, `sfx.asm`, and
    copies of `ball.asm`, `bricks.asm`, `paddle.asm` that report hits in the carry flag.
    Landmarks `$D404` and `$D405` added; outline and a "Sound" section in `content/README.md`.
  - **Verified:** full checks on the branch: 1977 tests in 88 files, typecheck, format, build,
    browser smoke, 44 lessons walked with 0 notes; lint failed on one regex in the facts test,
    fixed, then lint, typecheck, format and the facts test rerun (the whole suite was not).
    `src/course/facts-module-9.test.ts` (16 tests): pitch from the emulator's samples (7493 is
    440 Hz), what makes a note silent, registers read as 0, envelope times and levels, the gate,
    the driver's timing, the project's timeline. `node scripts/try-module-9.mjs`: all steps ok.
  - **Not verified:** nobody has listened (T-138). The effects' numbers are guesses by ear-less
    reasoning. No instruction is new in this module.
