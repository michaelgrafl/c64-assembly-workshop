---
id: T-066
title: An exercise can switch the C64 pane's keys to the joystick
status: todo
depends: [T-070]
decisions: [ADR-0018]
---
## Goal

In a joystick lesson the learner's arrow keys move the joystick without first finding the Keys
menu.

## Scope

Found in T-070. Live joystick input exists and works: the C64 pane's **Keys** menu has "Joystick 2
(arrows, space)" (`src/ui/panes/MachinePane.tsx`, `src/ui/machine/Screen.tsx`; arrows and space or
Ctrl for fire, sent with `setJoystick(2, mask)`; the browser smoke test holds up and reads bit 0
of `$DC00`). What is missing for module 5 (T-082) and Pong (T-084):

- The menu starts at "C64 keyboard" on every page load and is not remembered, so every joystick
  exercise begins with the learner's arrow keys moving the C64 cursor instead.
- Proposal: an exercise key `keys: joystick` (lesson format, additive) that sets the menu when the
  exercise opens, and a remembered choice otherwise. The learner can still change it.
- In joystick mode SPACE is fire, so a program that also reads the SPACE key cannot get it; say so
  in the menu's title, or map fire to Ctrl only when the exercise's runs use the SPACE key.
- Port 1 is not offered. Lessons use port 2 (port 1 shares `$DC01` with the keyboard); leave it out
  unless a lesson needs it.

## Acceptance

- Opening an exercise with `keys: joystick` sets the menu; arrows move joystick 2 in the running
  program. UI test and browser smoke test.
- Existing lessons open with the keyboard as before.

## Log
