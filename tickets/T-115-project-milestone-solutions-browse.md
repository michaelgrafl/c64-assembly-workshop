---
id: T-115
title: Show any passed milestone's reference solution in a project
status: done
depends: [T-073]
decisions: [ADR-0021]
---

## Goal

In a project (T-073) the Hints tab shows the hints and the reference solution of the current
milestone only. Once a milestone has passed, the learner may want to compare their code with its
reference solution, which is unlocked but not reachable.

## Scope

- In the Hints tab (or under each passed milestone in the Brief tab), let the learner pick a
  milestone and see its unlocked reference solution, with "Show the reference solution" as now.
- Keep the current milestone the default.

## Acceptance

- Browser smoke test: after milestone 1 of the fixture project 5.91 passes, its reference solution
  can be opened while milestone 2 is current.

## Log

### 2026-12-12 (implementation agent)

Decided: both places. The Hints tab gets a **Milestone** menu (shown once a milestone has passed)
that lists every passed milestone (✓) and the current one ("(current)"), in order; later
milestones are not offered, so the tab gives nothing away ahead. The current milestone stays the
default: opening the Hints tab from the tab bar always starts there. Under a passed (or regressed)
milestone in the Brief, "Hints and reference solution →" opens the Hints tab at that milestone.
The chosen milestone's hints, reference solution (same unlock rule, `solutionUnlocked`: passed or
3 test runs; "Show the reference solution" as before) and "Copy for AI chat" are shown.

Changed: `src/ui/course/ProjectView.tsx` (`hintsMilestones`, the menu, the Brief link;
`onHints(milestone?)`), `src/ui/panes/CoursePane.tsx` (the chosen milestone, reset on a tab
click), `src/ui/styles/app.css` (`.milestone-pick`), `docs/lesson-format.md` ("Projects", "In the
app").

Verified:

- `src/ui/course/ProjectView.test.tsx` (new, 4 tests, jsdom, the fixture 5.91): the offered
  milestones; no menu before a pass; after milestone 1 passed the menu lists 1 ✓ and 2 (current),
  milestone 2's solution is locked, choosing 1 shows "Show the reference solution", a tab click
  returns to milestone 2; the Brief link opens milestone 1 with its seen solution, and the current
  milestone has no such link.
- `scripts/smoke-project.mjs`, one new check: after milestone 1 passes and a reload, the Hints
  tab's menu opens milestone 1, "Show the reference solution" shows `frame-loop/main.asm` while
  milestone 2 is current (run alone: all checks ok). Looked at the Hints tab screenshot from the
  walk.

Open: nothing.

### 2026-12-12 orchestrator

Merged to main. On main with T-076, T-109 and the project follow-ups together: 1417 tests pass
with none skipped, lint, typecheck, format check and build pass, `npm run test:browser` passes and
the lesson walk completes all 24 lessons with 0 notes. Done.
