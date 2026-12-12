---
id: T-070
title: Lesson format: programs that keep running, scripted input, checks at a frame
status: done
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

### 2026-12-12 (implementation sub-agent)

Done, as proposed in ADR-0018 (`status: proposed`) and `docs/lesson-format.md`, "Scripted runs":

- **Format (additive).** An exercise may have `runs`: each with `id`, `title` (plain words, shown
  above its checks), optional `input` and `frames`, and its own `checks`; with `runs`, the
  exercise's `checks` are optional. Input is a list of holds `{ frames: 5-14, joy2: left }`
  (`joy1`, `joy2`: up/down/left/right/fire or none; `keys`: C64 key names; `frames`: `15`, `5-14`,
  `5-`). Every state check may carry `after: F`, `every: F-G` or `by: G`/`by: F-G`. New condition
  `change` (`address`, `amount`, `mask?`): the byte moved by `amount` since the end of the frame
  before; it needs a frame key. "Run for N frames and that is not a failure" was already there
  (`stop: frames`, ADR-0011); scripted runs use it.
- **Engine.** `spec.ts` (separate T-070 block at the end, plus the `change` kind and the `when`
  field), `runner.ts` (`RunHooks.input`, applied at frame boundaries counted from the first
  instruction), `evaluate.ts` (timed checks, `change`, one run per scripted run; results carry
  `run`, the run's title; `CheckReport.runs`). `parse.ts`/`exercise.ts` wire `Exercise.runs`.
- **App.** The check list shows each run's checks under its title (red when one fails); hint titles
  and "Copy for AI chat" know run checks. Fixture lesson 5.90 lives in `src/course/fixtures/`
  (not in `content/`): the check worker can always check it, the app lists it only with
  `?fixtures`.
- `src/course/parse.test.ts`: three expected error messages list the new allowed keys (`runs`;
  `after, every, by`; kind `change`). No lesson or check behaviour changed.

Verified:

- `npm test`: 1027 passed, none skipped (64tass toolchain linked). New tests:
  `src/checks/scripted.test.ts` (joystick 2 on `$DC00` and joystick 1 on `$DC01`, active low,
  bit 0 up to bit 4 fire, during exactly the given frames; overlapping holds; SPACE in the matrix,
  line 7 bit 4, a one-frame tap held 2 frames; every run starts with nothing held; a raster-line
  loop runs exactly once per 19 656-cycle frame; after/every/by and `change` messages; format
  errors with paths), `src/course/fixtures/fixtures.test.ts` (solutions pass, Make starter fails
  the right-hand runs, a 2-columns-per-frame variant fails with "at the end of frame 6: $00FB went
  from $12 to $10, expected $11" under "With the joystick held left for 10 frames"),
  `src/ui/panes/CoursePane.scripted.test.tsx` (runs under their titles, the failing run, the hint).
- `npm run test:browser`: passes, including `scripts/smoke-scripted.mjs` (5.90 with `?fixtures`:
  all 8 checks pass on the check machine, then the broken variant fails with the run and frame).
- `npm run build`, `lint`, `typecheck`, `format:check`: pass. `node scripts/walk-lessons.mjs`:
  13 lessons, 0 notes.
- **Speed.** Measured under Node with load average 9 to 12 on 4 cores (other agents running): a
  300-frame scripted run with an `every: 200-300` check takes 3.3 to 6.0 s, and plain emulation of
  the same 300 frames 2.9 to 4.7 s on the same machine, so sampling and input add about 10 to 20 %
  (about 1 ms per sampled frame for the 64 KB read). At the 4.6 ms per frame measured on an idle
  machine (T-004) that is about 1.5 s. In headless Chromium the fixture's 6 runs (240 frames in
  all) took 1466 ms under the same load. Keep runs short.
- Live joystick: present (Keys menu, "Joystick 2 (arrows, space)", smoke-tested). What is missing
  for module 5 is in T-066.

Open:

- Predictions are measured on a run without input.
- "Copy for AI chat" shows the machine at the end of the plain run, or else of the first failing
  scripted run, and its wording ("at the end of the check run") does not name that run.
- `src/course/fixtures/` ships in the build (a few KB), unseen without `?fixtures`.

### 2026-12-12 orchestrator

Read ADR-0018 and accepted it. Merged to main; one conflict in `scripts/smoke-browser.mjs` (T-024's
header checks and this ticket's scripted checks), resolved as a union. On main: 1030 tests pass
with none skipped, lint, typecheck, format check and build pass, `npm run test:browser` passes and
the lesson walk completes all 13 lessons with 0 notes. Done. Follow-up: T-066 (joystick mode per
exercise, needed by module 5). The 300-frame timing was measured on a loaded machine only.
