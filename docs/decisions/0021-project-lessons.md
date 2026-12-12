---
id: ADR-0021
title: A project is a lesson with a brief and milestones; one set of files, tests per milestone
status: accepted
date: 2026-12-12
decided-by: T-073 (proposal)
---
## Context
Pong (T-084) and Breakout (T-088) are built as projects (mockup 4): a spec and an ordered list of
milestones, each with tests, and no Recall/Learn/…/Make loop. The learner keeps one set of files
for the whole project. The lesson format (ADR-0011) knows exercises with checks, scripted runs and
checks at a frame (ADR-0018) and multi-file exercises (ADR-0019, which leaves the progress key of a
project's files to this decision). Progress is version 1 in localStorage (ADR-0013), and the owner
has real progress that must keep loading. Content is verified by the content harness (ADR-0003).
A scripted run costs about 5 ms per frame of emulation, and every "Assemble & run" runs the
checks, so tests that grow with every milestone need a limit.

## Decision
- **On disk a project is a lesson directory** (`content/module-<n>/<id>-<slug>/`) whose front
  matter has `project:` instead of `exercises`, `predictions` and `quiz`. The body is the brief:
  free Markdown, `##` headings allowed. `project` holds the learner's starting files (`starter`,
  the entry; `files`; `library`, as in ADR-0019), the `.prg` export name (`export: pong.prg`),
  run defaults (`entry`, `frames`, `stop`) and `milestones`, in order. A milestone has `id`,
  `title`, `description` (Markdown), `checks` and/or `runs` (ADR-0018), `hints`, and may override
  `frames` and `stop`. `review` and `introduces` work as in other lessons; review questions are
  optional.
- **Reference solutions by convention:** milestone `<id>`'s complete program up to that milestone
  is the directory `<id>/` in the project directory, its files under the learner's names (the
  entry under the starter's name), without the library files, which come from the project.
- **Model:** `Lesson.project` holds the brief and the milestones; the parser also gives the lesson
  one `make` exercise that carries the project's file set (starter, files, library) and one
  section (`make`, the brief). So the editor, file tabs, live assembly, debugger and `.prg` export
  work on a project unchanged.
- **Progress stays version 1** with one optional field (ADR-0013): the project's one set of files
  is stored where a Make exercise's are, `code.make` and `files.make` (ADR-0019's shape), and
  `milestones?: { [milestone id]: ExerciseProgress }` holds each milestone's attempts, pass, hints,
  solution seen and latest results. `exercises.make` counts Assemble & runs and is `passed` once
  every milestone has passed: that is when the project is complete.
- **Which tests run:** the current milestone is the first one not passed (a pass is kept, as for
  exercises). "Assemble & run" runs its tests first; if they pass, the next milestone's, until one
  fails; then the earlier milestones' tests, so a regression shows (in red, without taking the
  pass away). Each milestone is one check request (`CheckRequest.milestone`), so the course pane
  shows each milestone's results as they arrive and says which milestone is being tested.
- **Budget:** a milestone's runs may last at most 300 frames together (its plain run when it has
  one, plus every scripted run), about 1.5 s of emulation; the parser rejects more. The current
  milestone's results arrive within that; a full regression pass of seven milestones takes up to
  about 10 s and runs while the learner keeps working.
- **Harness (ADR-0003) for projects:** every milestone's reference solution assembles without
  errors or warnings and passes its own checks and every earlier milestone's; the previous
  milestone's solution (for the first, the starter) fails at least one check of the milestone.
- **Solution unlock** per milestone as for exercises: after `SOLUTION_AFTER_ATTEMPTS` check runs
  of that milestone, or once it passed.
- **Elsewhere:** a project counts as one lesson in the progress count and on the course map
  (marked as a project with its milestone count); its review questions join the queue once it is
  complete; "Copy for AI chat" sends the brief, the milestone's description and its tests; the
  `.prg` export uses `export`. Mockup 4's "Tutor" and "Code review" are an LLM and stay out
  (ADR-0001).

Details: `docs/lesson-format.md` ("Projects"), `docs/progress-format.md`.

## Consequences
- Progress written before this change loads unchanged and means the same (no project lessons
  existed; `milestones` is new and optional). An older app drops `milestones` (ADR-0013's known cost).
- Each milestone's solution directory repeats the files of the previous one with its changes.
  That is deliberate: each one is the complete program the learner might have at that point, and
  the harness runs it as it is.
- A project cannot also have predictions or a quiz; the brief cannot be split into steps.
- Milestone tests are limited to what 300 frames can show. Longer play (a whole game) belongs in
  the browser walk, not in the milestone tests.
- Projects get a few UI parts of their own (the milestone list, per-milestone hints and solution);
  everything that works on the file set is shared with exercises.

## Alternatives considered
- **A separate content kind outside `content/module-*/`** (its own loader and model): no
  `make` exercise trick, but the course map, progress count, routing, review and the workbench
  would all need a second path for one kind of lesson.
- **Milestone descriptions as `##` sections of the body** matched to the milestones by order or
  by heading: Markdown is nicer to write than YAML block scalars, but the match is easy to break by
  reordering, and the brief itself wants `##` headings. `description: |` keeps a milestone in one
  place.
- **A `solution:` key per milestone** naming any directory, or solutions as single files plus
  diffs: more flexible or less duplication, but a convention is one thing less to write and check,
  and a diff is not something the learner can read as a program.
- **A new progress key `project: { code, files, milestones }`**: honest about what it is, but every
  part of the editor, live assembly and reset that reads `code.make`/`files.make` would need a
  second path.
- **Running every milestone's tests on every run, all at once:** simplest, but the learner waits
  for regression tests before seeing the milestone they work on. **Only the current milestone's
  tests:** fast, but a regression in earlier work goes unnoticed until the end.
- **Unpassing a milestone on a regression:** the current milestone would jump back and forth while
  the learner edits; the red results show the regression without that.
