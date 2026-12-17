---
id: T-088
title: Capstone: Breakout
status: done
depends: [T-087, T-073, T-072]
decisions: [ADR-0003, ADR-0021, ADR-0025]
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

- 2026-12-17: Done by the orchestrator. Lesson 10.1: a brief, an empty `main.asm`, seven milestones
  with tests and hints, and a reference solution per milestone (eight files at the end). Scripted
  runs can now set memory at a frame (ADR-0025), so a test can put the ball next to a brick instead
  of playing up to it.
  - Verified: full check run on the branch (1992 tests, lint, typecheck, format, build, browser
    smoke, all 45 lessons walked with 0 notes). `scripts/play-breakout.mjs`, run by the walk, plays
    the solution in Chromium from the title to GAME OVER and exports it
    (`docs/progress/T-088-{title,play,over}.png`).
  - A bot played about 33 000 frames in the emulator: eleven walls cleared, the score exact after
    each, no missed frame. That run was before the level counter became decimal.
  - The exported `breakout.prg` was autostarted in VICE 3.9 (built under `.toolchain/vice`, headless
    I/O, no system packages): title, serve, bricks, lost balls and GAME OVER are right
    (`docs/progress/T-088-vice.png`). How it was driven: `x64sc +logcolorize -sounddev dummy
    -controlport2device 37 -remotemonitor -remotemonitoraddress ip4://127.0.0.1:6519
    -autostartprgmode 1 -autostart breakout.prg`, then in the monitor `jpdb 1 ef` (fire down on
    port 2), `jpdb 1 ff` (up) and `scrsh "file.bmp" 0`.
  - Fixed on the way: a held fire button that restarted and served in one press; a ball stuck
    against a side wall after a paddle hit (walls now turn the ball only when it flies at them, and
    a test covers it).
  - Not verified: a real C64, NTSC, how the effects sound (T-138), how it feels to play by hand.
