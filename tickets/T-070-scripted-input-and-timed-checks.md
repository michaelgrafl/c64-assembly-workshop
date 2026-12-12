---
id: T-070
title: Lesson format: programs that keep running, scripted input, checks at a frame
status: todo
depends: [T-004, T-007]
decisions: [ADR-0011, ADR-0012]
---

## Goal

Lessons from module 5 on can check a program that never returns to BASIC and reacts to the joystick or keyboard.

## Scope

Today a check run ends when the program returns, a frame budget runs out, or the CPU jams, and
nothing can press a key or move the joystick during it (ADR-0011). Add, additively:

- A run option for programs that loop forever: run for N frames, and that is not a failure.
- An input script per exercise run: at frame F, joystick (port 2 and port 1) directions and fire
  down or up, and C64 keys down or up. Deterministic.
- Checks at a point in time ("after frame F", "at every frame from F to G", "at some frame up to
  F") on the existing check kinds, so "the paddle moved 2 pixels per frame while the joystick was
  held left" can be written.
- Several scripted runs per exercise (for example: left, right, nothing), each with its checks.
- The course pane's hidden check machine (ADR-0012) runs them; results show which run failed, in
  plain words ("With the joystick held left for 10 frames: ...").
- Check kinds for sprites are not part of this ticket (module 6 adds what it needs).

Record the format in a proposed ADR-0018 and in `docs/lesson-format.md`. Keep check runs fast:
say in the Log how long a 300-frame scripted run takes.

## Acceptance

- A test lesson fixture with a frame loop that moves a character with the joystick passes its
  scripted checks, and a broken variant fails with a message naming the run and the frame.
- The course pane shows those results; covered by a UI test and the browser smoke test.
- All existing lessons and checks are unchanged.

## Log
