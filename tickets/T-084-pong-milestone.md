---
id: T-084
title: Milestone: Pong
status: todo
depends: [T-083, T-073]
decisions: [ADR-0003]
---

## Goal

The learner's first complete game, as a project lesson (T-073).

## Scope

A two-paddle Pong: joystick in port 2 against a simple computer paddle (or a second joystick:
decide), ball as a sprite, paddles as sprites or characters, score for both sides, serve after a
point, a winner at a stated score. About 6 milestones, each with scripted tests. Uses only what
modules 0 to 6 taught (no interrupts, no sound). The brief gives the spec and the memory layout
it suggests; the reference solution is multi-file.
Set the milestone module in `src/course/modules.ts`.

## Acceptance

- The harness rules for projects pass for every milestone.
- The reference solution is played in the browser for a whole game by the walk script or the
  smoke test (scripted joystick), and a screenshot is in `docs/progress/`.

## Log
