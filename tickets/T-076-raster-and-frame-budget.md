---
id: T-076
title: Raster view and frame budget
status: todo
depends: [T-079, T-006]
decisions: [ADR-0016]
---

## Goal

The learner sees where on the screen their code runs and how much of a frame it uses.

## Scope

- Frame budget, as in mockup 4: of the 19,656 cycles of a PAL frame, how many the learner's
  code used in the last frame (code with a source line, including subroutines it calls in the
  ROM or not: decide and say), split by top-level label or by file when that is cheap.
- Raster view: the 312 lines with the visible area marked, where the program wrote to video
  registers during the frame (line and register), where a raster interrupt is set (`$D012`,
  `$D011` bit 7) and where the handler ran.
- Must not slow free running noticeably: measure and say in the Log.

## Acceptance

- Tests on the real emulator: a loop of known length reports its cycle count within a stated
  tolerance; a raster interrupt at line 100 that changes `$D021` shows at line 100.
- Browser test: both views update while a program runs.

## Log
