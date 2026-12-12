---
id: T-081
title: Write module 4: structure, `plot(x, y, char)` and a playfield
status: todo
depends: [T-080]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 4: subroutines, the stack, tables, `(zp),Y`. Project: `plot(x, y, char)` and a playfield.

## Scope

About 5 lessons, for example: `jsr`/`rts` and passing values in registers (Over and the stack
  view in the debugger); `pha` `pla` `php` `plp` and what `jsr` pushes; tables of low and high
  bytes (`<` and `>`), row addresses; zero-page pointers and `(zp),y`; project: a `plot` routine
  and a playfield border drawn with it. The project's `plot` is reused by modules 5 to 8, so fix
  its interface in `content/README.md`.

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

- As T-080, for modules 0 to 4.

## Log
