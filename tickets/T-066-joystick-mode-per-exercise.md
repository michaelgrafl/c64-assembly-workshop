---
id: T-066
title: An exercise can switch the C64 pane's keys to the joystick
status: done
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

### 2026-12-12: implemented (sub-agent)

**Decided:**

- **Exercise key** `keys: keyboard | joystick | two-joysticks` (additive, optional, per exercise;
  absent = `keyboard`, so existing lessons open as before). Parsed in its own file,
  `src/course/keys.ts` (`parseExerciseKeys`); `parse.ts` only gains the key name and one call.
  A Modify that takes Run's starter does not take Run's `keys` (each exercise says its own).
  Documented in `docs/lesson-format.md`, "What the keys do", and in `docs/architecture.md`.
- **Remembering:** the learner's change of the Keys menu is remembered *per exercise*
  (localStorage `machine.keys`, `{ "5.90/run": "keyboard" }`; a choice equal to the exercise's own
  setting is dropped). A global "last choice" would carry joystick mode into keyboard lessons, so
  the exercise's setting decides unless the learner changed it for that exercise.
- **SPACE vs fire:** when one of the exercise's scripted runs holds the SPACE key, the program
  reads SPACE: in joystick mode SPACE then stays a key and only Ctrl is fire. The menu entry reads
  "Joystick 2 (arrows, Ctrl)" and the note says so (`readsSpaceKey`).
- **Port 1: offered**, off by default, as "Joysticks 1 and 2 (WASD, arrows)" (`two-joysticks`):
  joystick 1 = W A S D by key position (`KeyboardEvent.code`, so AZERTY works) and left Shift for
  fire; joystick 2 = arrows and right Shift. No Ctrl in this mode, because Ctrl+W closes the
  browser tab and a page cannot prevent it; SPACE stays a key. Cheap: `Screen` now keeps one mask
  per port. The menu's note says the C64 reads joystick 1 as keys too.
- **Seeing the mode:** in a joystick mode the Keys menu is highlighted (warn colours) and a line
  under the C64 screen says which keys move which joystick, that other keys type, and "Keys menu:
  C64 keyboard to type with every key". The screen's accessible name says the mode too (without
  the word "Keys", so `getByLabel('Keys')` in the smoke tests still finds only the menu).
- **Focus:** unchanged and now tested: key events reach the C64 only from the canvas's own
  handlers, so typing in the editor never moves a joystick; blur lets go of both joysticks.

**Verified in the emulator** (`src/emulator/machine.test.ts`, "joystick 1 looks like keys in $DC01
and the KERNAL types with it"): at the BASIC prompt, joystick 1 right makes the KERNAL type `2`;
in a program with `$DC00 = $FF` a held key `1` does not show in `$DC01` but joystick 1 up does
(`$FE`); with `$DC00 = $7F` (row 7) key `1` and joystick 1 up both read `$FE`. This matches chips'
wiring (`c64.h`: port B input = keyboard columns OR joystick 1). While exploring I also saw
joystick 1 fire type a shifted SPACE and down type `←` at the prompt (not asserted).

**Changed:** `src/course/keys.ts` (+test), `lesson.ts` (`Exercise.keys`), `parse.ts` (one key,
one call), `index.ts` (export); `src/ui/machine/keyMode.ts` (+`keyMode.test.tsx`: mapping,
storage, Workbench opening 5.90 vs 2.3, focus, two joysticks, remembered choice, SPACE),
`Screen.tsx`, `MachinePane.tsx`, `Workbench.tsx`, `app.css`; fixture 5.90 has `keys: joystick`
on Run and Make; `scripts/smoke-joystick.mjs` (one import and one call in `smoke-browser.mjs`):
5.90 opens in joystick mode with the note, arrows in the editor do not move the ball, arrows on the
screen do (column 20 → 0 → 11), switching to the keyboard survives a reload, W in two-joystick
mode clears `$DC01` bit 0. `parse.test.ts`: the list of allowed keys in one message gains `keys`.
Screenshots of both modes at 1440 and 1280 px looked right (not committed).

**Open:** in a joystick lesson the note under the screen takes its height (two lines, three in
two-joystick mode, at the default 496 px pane) from the open tool; I did not measure it against
T-095's minimum tool height. T-082 and T-084 lesson text should still say which keys move the joystick.


### 2026-12-12 orchestrator

Merged to main without conflicts. On main: 1338 tests pass with none skipped, lint, typecheck,
format check and build pass, `npm run test:browser` passes and the lesson walk completes all 24
lessons with 0 notes. Done.
