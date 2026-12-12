---
id: T-073
title: Project lessons: a brief, milestones with tests, no step-by-step
status: done
depends: [T-070, T-071]
decisions: [ADR-0011, ADR-0003]
---

## Goal

Pong and Breakout are built as projects: a spec and an ordered list of milestones, each with tests, as in `design/screenshots/4-capstone.png`.

## Scope

- A lesson kind `project` in the lesson format: a brief (Markdown), and milestones in order.
  Each milestone has a title, a short description, checks (using T-070's scripted runs), hints,
  and a reference solution that is the complete program up to that milestone.
- The course pane shows the brief and the milestone list with each milestone's tests and which
  pass or fail; the current milestone is the first one not passed. The learner keeps one set of
  files for the whole project. A milestone's reference solution unlocks like a lesson's does.
- The content harness runs every milestone's reference solution against that milestone's and
  all earlier milestones' checks, and checks that the previous milestone's solution fails.
- Progress, the course map and "Copy for AI chat" understand projects.
- Mockup 4's "Tutor" and "Code review" are an LLM and stay out (ADR-0001).

Record the format in a proposed ADR and in `docs/lesson-format.md`.

## Acceptance

- A fixture project with three milestones works end to end in the course pane; browser smoke
  test.
- The harness rules above are tests.

## Log

### 2026-12-12 (implementation agent)

Done:

- **Format** (ADR-0021, proposed; `docs/lesson-format.md` "Projects"): a lesson whose front matter
  has `project:` (starter, files, library, `export: pong.prg`, run defaults, `milestones`). The
  body is the brief. A milestone has `id`, `title`, `description` (Markdown), `checks` and/or
  `runs`, `hints`, optional `frames`/`stop`. Its reference solution is the directory `<id>/`: the
  complete program up to it under the learner's file names (library files come from the project).
  Parser in `src/course/parse-project.ts`, hooked into `parse.ts` in one separate block (four
  helpers there are now exported). The parser also gives the lesson one `make` exercise carrying
  the file set and one `make` section (the brief), so editor, tabs, live assembly, debugger, reset
  and export work unchanged.
- **Budget:** a milestone's runs may last at most 300 frames together (`MILESTONE_FRAMES`), checked
  by the parser.
- **Progress** (additive, version 1): files in `code.make`/`files.make`; new optional
  `milestones: { id: ExerciseProgress }`; `exercises.make.passed` once every milestone passed.
  `lessonComplete` for a project = every milestone passed. `docs/progress-format.md` updated.
- **Runs** (`src/course/project.ts`, `src/ui/course/projectRun.ts`): Assemble & run tests the
  current milestone (first not passed), the following ones while they pass, then the earlier ones;
  one check request per milestone (`CheckRequest.milestone`), results shown as they arrive with
  "testing milestone n…". A regression shows red (state `regressed`) without taking the pass away.
- **UI:** Brief tab (brief in a `<details>`, milestone list with tests; current and regressed
  milestones open), Hints tab (current milestone's hints, its reference solution unlocking after 3
  test runs or a pass, Copy for AI chat), Notes. Top bar: "· milestone 2 of 3" / "· complete".
  Course map: "project · 1 / 3 milestones". Export uses `export`. No Tutor, no Code review.
- **Copy for AI chat:** brief + "### Milestone n of N: title" + description, the milestone's tests
  and revealed hints, heading "(a project, milestone n of N)".
- **Harness:** `projectHarness` (solution of each milestone assembles cleanly and passes its own
  and all earlier milestones' tests; the previous solution, or the starter, fails the milestone);
  run by `content.test.ts` for project lessons (review questions optional there).
- **Fixture** `src/course/fixtures/module-5/5.91-project-fixture`: three milestones (frame loop,
  draw a paddle, joystick moves it), multi-file, library.

Verified:

- `src/course/fixtures/project-fixture.test.ts` (13 tests): the fixture passes the harness; broken
  copies trip each rule (solution fails an earlier milestone, starter passes, previous solution
  passes, assembler warning); format errors; milestone order; progress and its reload; the AI
  export. All on the real emulator.
- `scripts/smoke-project.mjs` (called from `smoke-browser.mjs`, 14 checks): the fixture in
  Chromium end to end: milestone 1's solution passes 1 and shows 2's failures, reload keeps it,
  Hints tab follows, the last solution completes the project, export named paddle.prg.
  Screenshot `docs/progress/T-073-project.png` (flag `--project-screenshot`).
- One final run: `npm test` 57 files, 1251 tests, none skipped; `npm run build`, `lint`,
  `typecheck`, `format:check` pass; `npm run test:browser` passes (316 ok, 0 FAIL);
  `node scripts/walk-lessons.mjs` 19 lessons, 0 notes.

Open:

- T-114: the lesson walk does not know project lessons yet (needed once Pong is in `content/`).
- T-115: reference solutions of earlier (passed) milestones are not reachable in the UI.
- Timing of the per-milestone budget is the estimate from ADR-0018 (about 5 ms/frame); I did not
  measure a 300-frame milestone in the browser.
- `checkSolution(lesson, 'make')` on a project is meaningless (relative includes from `<id>/`);
  nothing calls it for projects, the harness uses `checkMilestoneSolution`.

### 2026-12-12 orchestrator

Merged to main (conflicts with tickets built in parallel resolved as unions; see the merge commit).
On main: 1394 tests pass with none skipped, lint, typecheck, format check and build pass,
`npm run test:browser` passes and the lesson walk completes all 24 lessons with 0 notes. Done.
ADR-0021 read and accepted. Follow-ups: T-114, T-115, T-116 (in flight).
