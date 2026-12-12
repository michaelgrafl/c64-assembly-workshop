---
id: T-127
title: Mention the raster view in module 5 once it exists
status: todo
depends: [T-076, T-082]
decisions: [ADR-0003]
---

## Goal

Module 5 (T-082) was written while the raster view / frame budget (T-076) was being built, so its
lessons explain where in the frame the work happens without the tool. Once T-076 is merged, add a
sentence (and a UI instruction, tried in Chromium) at these places:

- 5.1 Learn, "Waiting for line 250": the raster view shows the loop waiting in `wait` for most of
  the frame and the ball's work as a short stretch starting at line 250.
- 5.1 Learn, "Keep the interrupt out" (or its Run step): with `sei` taken out, the KERNAL
  interrupt shows up in the frame, now and then across line 250.
- 5.4 Learn, "Rub out, move, draw": the frame budget shows how little of the frame the paddle's ten
  `plot` calls take (measured in `src/course/facts-module-5.test.ts`: the work ends between line
  250 and line 300).
- 5.4 Run: after the breakpoint on `inc paddle`, the raster view shows the beam below the text
  rows while the paddle is redrawn.

## Scope

Lesson text in `content/module-5/` and, if the tool needs it, the walk in
`scripts/walk-lessons.mjs`. Every new fact gets a test or a citation as before.

## Log
