---
id: T-088
title: Capstone: Breakout
status: in-progress
depends: [T-087, T-073, T-072]
decisions: [ADR-0003]
---

## Goal

Module 10: the learner writes Breakout from a spec and milestone tests, and exports `breakout.prg`.

## Scope

A project lesson with the seven milestones of mockup 4 (frame loop on a raster interrupt;
paddle follows the joystick, clamped; ball moves and bounces off walls and paddle; ball removes
the brick it hits and reflects; score in BCD, lives, game over; sound effects; title screen,
second level, tuning). No starter code. The brief is the spec: screen layout, rules, suggested
files and memory map, what each milestone's tests look at. Multi-file reference solution.

## Acceptance

- The harness rules for projects pass for every milestone.
- The reference solution is played in the browser by a script (title, clear some bricks, lose
  the lives, game over), screenshot in `docs/progress/`.
- The exported `breakout.prg` of the reference solution starts from a cold-booted machine by
  loading and RUN, with no dependence on the workshop. If a project-local VICE can be built
  without system packages, run it there too; if not, say so.

## Log
