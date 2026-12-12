---
id: T-114
title: The lesson walk completes project lessons
status: todo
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
