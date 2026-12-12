---
id: ADR-0018
title: Exercises have scripted runs with joystick and key input, and state checks can be judged at a frame
status: accepted
date: 2026-12-12
decided-by: T-070 (proposal)
---
## Context
From module 5 on, lesson programs loop forever and react to the joystick or the keyboard: a paddle
that moves one column per frame while the joystick is held, stops at the walls and stops when the
joystick is let go; later sprites (module 6) and Pong as a project with milestone tests (T-073,
T-084). ADR-0011's check runs already have `stop: frames` for programs that keep running, and a
`within` check, but nothing can press a key or move the joystick during a run, and every state
check looks at the machine once, when the run ends. "Moved 2 pixels per frame while the joystick
was held left" cannot be written. Checks must stay deterministic and fast (they run on every
Assemble & run, on the check machine of ADR-0012), and the format must stay pleasant to write by
hand. Every existing lesson and check must keep working unchanged.

## Decision
- **Scripted runs.** An exercise may have `runs`: a list of runs, each with an `id`, a plain-words
  `title` ("With the joystick held left for 10 frames"), optional `input`, optional `frames`, and
  its own `checks`. Each run starts from the boot snapshot (ADR-0011) like every check run, so runs
  are independent and deterministic. With `runs`, the exercise's own `checks` are optional; its
  plain run (no input) only happens if one of them needs it. Check ids are unique across the
  exercise and its runs, so hints and progress keep referring to a check by id.
- **Input** is a list of holds: `{ frames: 5-14, joy2: left }`, `{ frames: 20, keys: space }`,
  `frames: 5-` for "to the end". Joystick ports 1 and 2 (`up` `down` `left` `right` `fire`) and C64
  keys by their matrix names. Holds may overlap (the union is held). Input for frame F is set at the
  start of frame F, at an exact cycle count from the program's first instruction. Joysticks go to
  `Machine.setJoystick`; keys to `Machine.keyDown`/`keyUp`, which keep a key down and up at least
  2 frames, like a real tap.
- **Frames** count from the program's first instruction: frame F ends F × 19 656 cycles after it
  (one PAL picture). This is the same clock as `frames` and `within` today.
- **Checks at a frame.** Every state check may carry one of `after: F` (at the end of frame F),
  `every: F-G` (at the end of each of those frames) or `by: G` / `by: F-G` (at the end of at least
  one of them). Without them a check is judged at the end of the run, as before. A failing detail
  starts with the frame: `at the end of frame 6: $00FB went from $12 to $10, expected $11`.
- **A `change` condition**, `{ kind: change, address, amount, mask? }`: the byte equals its value at
  the end of the frame before plus `amount` (signed, modulo 256). It needs a frame key. It is what
  makes "moves N per frame" checkable without fixing the start position or the phase of the
  learner's frame loop.
- **Results** of a run's checks carry the run's title (`CheckResult.run`). The course pane lists
  each run's checks under its title; "Copy for AI chat" writes `run title: check title`.
- **Fixture lessons** that test the format live in `src/course/fixtures/`, outside `content/`: the
  content harness and the course map never count them. The check machine can always check them;
  the app shows them only when opened with `?fixtures` (used by the browser smoke test).

Details: `docs/lesson-format.md`, "Scripted runs".

## Consequences
- Additive: no existing key changes meaning; lessons without `runs` and checks without frame keys
  parse and run exactly as before (all existing content and check tests pass unchanged).
- Each run costs its full frames of emulation; timed checks add a 64 KB memory read per sampled
  frame (about 1 ms). Authors keep runs short; three 40-frame runs cost about as much as one
  120-frame run.
- A program that disables interrupts (`sei`) still sees the joystick; one that relies on the KERNAL
  keyboard scan (`GETIN`) needs interrupts on and keys held at least 2 frames, which the input
  already guarantees.
- Predictions are still measured on a run without input; a prediction about scripted input would
  need a new measure.
- Module 6 adds sprite check kinds on top of this (T-083); projects (T-073) reuse `runs` per
  milestone.
- The fixture lesson ships in the build (a few KB), invisible without `?fixtures`.

## Alternatives considered
- **An input timeline of events** (`at: 5, joy2: left` … `at: 15, joy2: none`): as deterministic,
  but every hold needs two entries and a forgotten release silently holds the joystick for the rest
  of the run. Holds over frame ranges read like the task ("held left for 10 frames").
- **One run with all input in sequence** (left, then right, then nothing) instead of several runs:
  one emulation instead of three, but a fault early in the script (the paddle stuck at a wall)
  makes every later check fail too, and the learner cannot tell which behaviour is wrong. Separate
  runs fail separately and name themselves.
- **A timed wrapper check** like `within` (`kind: at, frame: 15, check: {...}`): no new keys on
  the state checks, but every timed check becomes two levels deep, and `every` would need a third
  wrapper kind. A key on the check itself is shorter and reads as English.
- **Absolute positions only** (memory equals X at frame F), without `change`: works for the
  reference solution, but a learner whose loop waits for another raster line moves one frame
  earlier or later and fails for no visible reason.
- **Frames counted from the VIC-II's frame start (raster line 0)** instead of from the program's
  start: matches what the learner sees on screen, but the phase between the program's start and
  line 0 is arbitrary; counting from the start keeps today's `frames` and `within` clock.
- **Typing input through `typeText`**: it queues characters for BASIC, not held keys, and cannot
  hold a key for a given time.
