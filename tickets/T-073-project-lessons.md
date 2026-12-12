---
id: T-073
title: Project lessons: a brief, milestones with tests, no step-by-step
status: todo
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
