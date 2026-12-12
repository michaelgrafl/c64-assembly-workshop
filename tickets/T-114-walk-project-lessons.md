---
id: T-114
title: The lesson walk completes project lessons
status: done
depends: [T-073]
decisions: [ADR-0021]
---

## Goal

`scripts/walk-lessons.mjs` walks every lesson in `content/` through the real app. Project lessons
(T-073) have no step loop: a Brief tab and milestones instead of Continue buttons. When Pong
(T-084) lands in `content/`, the walk must complete it too.

## Scope

- For a project lesson: open it, then for each milestone put that milestone's reference solution
  (`<id>/` in the lesson directory) into the editor's files (adding files the solution has and the
  starter does not), press Assemble & run, and wait until the milestone shows as passed and no
  milestone is being tested (`[data-testid=milestone-testing]` gone). At the end the course pane
  says "✓ Project complete".
- Note anything unexpected as the walk does for lessons.
- `scripts/smoke-project.mjs` shows how to drive the fixture project 5.91.

## Acceptance

- The walk completes a project lesson (try it on a copy of the fixture project under `content/`,
  then remove the copy) with 0 notes.

## Log

### 2026-12-12 (implementation agent)

Done:

- `scripts/walk-project.mjs` (new): `walkProject` completes a project lesson. For each milestone in
  order it types the files of `<id>/` into the editor's files (adding a file through "Add a file"
  when the editor lacks it), presses Assemble & run and waits until the expected test runs are
  stored (this milestone, the next one if this one passed, the earlier ones) and
  `[data-testid=milestone-testing]` is gone. Then it expects the milestone states "1..i passed,
  i+1 current, rest later" and notes anything else, screenshots the course pane
  (`<id>-<milestone>.png`, plus `<id>-hints.png`), and at the end expects "✓ Project complete".
  It notes alerts, content wider than the pane and unrendered Markdown in the Brief (at the start
  and the end) and the Hints tab, like the step walk.
- `scripts/walk-lessons.mjs`: one import and one call site (`if (l.front.project) { … continue; }`
  at the top of the lesson loop), so T-082's joystick changes merge cleanly. New flag
  `--fixtures`: walk the project lessons in `src/course/fixtures/` (opened with `?fixtures`)
  instead of `content/`. The out dir is now the first argument that is not a flag.
- `docs/lesson-format.md` ("Projects"): one item on the walk and `--fixtures`.

Verified:

- `node scripts/walk-lessons.mjs --fixtures`: 5.91 completed, 0 notes (about 10 s).
- Acceptance: with a copy of the fixture project in `content/module-5/` (and a build with it), the
  full walk did all 25 lessons with 0 notes; the copy was removed again (not committed).
- Negative: with `draw/paddle.asm` broken on disk (`$a0` → `$a1`), the fixture walk noted
  `5.91 milestone draw: the reference solution gave "frame-loop:passed draw:current move:later",
  expected "frame-loop:passed draw:passed move:current"` (1 note, no timeout); file restored.

Open:

- The walk's wait assumes the harness rule that milestone i's solution fails milestone i+1 (so
  exactly one extra test run). A project that breaks it is caught by the content tests first.
- Longer play (a whole game, ADR-0021 "Consequences") is not walked; that would be per-project
  scripted input, for T-084/T-088 to add if they want it.

### 2026-12-12 orchestrator

Merged to main. On main with T-076, T-109 and the project follow-ups together: 1417 tests pass
with none skipped, lint, typecheck, format check and build pass, `npm run test:browser` passes and
the lesson walk completes all 24 lessons with 0 notes. Done.
