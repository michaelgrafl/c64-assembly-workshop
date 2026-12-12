---
id: T-116
title: A project can switch the C64 pane's keys to the joystick
status: done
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

### 2026-12-12 (implementation agent)

Done:

- `keys` on `project:` (optional; `keyboard`, `joystick`, `two-joysticks`), parsed with T-066's
  `parseExerciseKeys` in `parse-project.ts` and put on the project's `make` exercise, so the
  Workbench's existing `exerciseKeys` and the remembered choice per lesson (`<id>/make` in
  `machine.keys`) work unchanged.
- "SPACE stays a key": `projectReadsSpaceKey(project)` in `src/course/keys.ts` (true when a scripted
  run of any milestone holds SPACE); the Workbench uses it for a project instead of
  `readsSpaceKey(exercise)`.
- Fixture 5.91 has `keys: joystick`. Documented in `docs/lesson-format.md` ("What the keys do" and
  "Projects") and one sentence in `docs/architecture.md`.

Verified:

- `src/course/fixtures/project-fixture.test.ts`: the fixture's file set has `keys: joystick`; a new
  test parses projects without `keys` (keyboard), with `two-joysticks`, a misspelt value (error
  message), and a milestone whose run holds SPACE (`projectReadsSpaceKey` true, false otherwise).
- `scripts/smoke-project.mjs`: one new check, 5.91 opens with the Keys menu at "joystick" and the
  key note shown (run alone against the build: all 15 checks ok).

Open: nothing.

### 2026-12-12 orchestrator

Merged to main. On main with T-076, T-109 and the project follow-ups together: 1417 tests pass
with none skipped, lint, typecheck, format check and build pass, `npm run test:browser` passes and
the lesson walk completes all 24 lessons with 0 notes. Done.
