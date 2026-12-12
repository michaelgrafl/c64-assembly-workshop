---
id: T-116
title: A project can switch the C64 pane's keys to the joystick
status: todo
depends: [T-066, T-073]
decisions: [ADR-0021]
---

## Goal

Pong and Breakout open with the arrow keys moving the joystick, like a joystick exercise.

## Scope

T-066 (`keys: joystick | two-joysticks` on an exercise) and T-073 (project lessons) were built in
parallel, so a project has no `keys`. Add `keys` to `project:` (one value for the whole project,
same values and the same remembered choice per lesson), with "SPACE stays a key" decided from the
milestones' scripted runs as for an exercise. Document it in `docs/lesson-format.md` ("Projects"
and "What the keys do"). Use it in the fixture project 5.91.

## Acceptance

- The fixture project opens in joystick mode; parser test and a line in the browser smoke test.

## Log
