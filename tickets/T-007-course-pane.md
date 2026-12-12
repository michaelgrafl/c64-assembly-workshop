---
id: T-007
title: Build the course pane and progress storage
status: done
depends: [T-004, T-005]
decisions: [ADR-0001, ADR-0002]
---
## Goal
Lessons are playable end to end.

## Scope
Lesson renderer, step bar, predictions compared with machine results, live check list, hint ladder,
reference solution unlock, notes, progress and code stored in the browser with export / import.

## Acceptance
Both sample lessons can be completed in the browser; progress survives a reload.

## Log

### 2026-12-12 (T-007 implementation)
Done:
- Course pane (`src/ui/panes/CoursePane.tsx`, `src/ui/course/`): tabs Lesson / Hints / Notes; step
  bar (click any step), step text rendered with `marked` (ADR-0014), predictions locked in before
  the machine's values are shown with the lesson's explanation, live check list (expected before a
  run, detail on failure, time per run), hint ladder (one at a time, `hintsFor` order, a hint about
  a now-passing check is marked "no longer applies"), reference solution unlocking after 3 attempts
  or a pass, a slot for T-008's "Copy for AI chat", Continue / Next lesson, notes.
- Progress (`src/course/progress.ts`, `store.ts`, ADR-0013, `docs/progress-format.md`): versioned
  JSON in localStorage, pure update functions, validation/migration, export/import (course map page,
  which is a lesson list until T-009). Routes `#/` (continue), `#/lesson/<id>`, `#/map`.
- Checks in the browser (ADR-0012): a second web worker with its own C64 (`src/ui/course/checkWorker.ts`,
  `checker.ts`, `src/course/check-service.ts`). "Assemble & run" launches `assembleExercise`'s program on
  the visible machine and sends the same code to the check machine; the UI compares the PRGs.
- One `bootToReady`/`launch`: `src/checks/runner.ts` now uses `src/runtime/launch.ts`
  (`src/checks/same-start.test.ts`: byte-identical boot snapshots, same screen after a run).

Verified: `npm test` (573 passed), `npm run build`, `lint`, `typecheck`, `format:check`,
`npm run test:browser` (extended: lessons 2.3 and 2.4 completed end to end in headless Chromium,
including a failing 2.3 Modify attempt with its check message and keyed hint, a reload that keeps
step, results, hint and attempts, the 2.4 Make failure with its hint, the lesson list and the
continue route). Check runs in the browser: median 15–17 ms, max ~30 ms. Screenshots:
`docs/progress/T-007-lesson.png`, `docs/progress/T-007-failing.png`.

Open: ADR-0012/0013/0014 are proposed. The visible run now starts lesson programs with `RUN` (the
stub), not `SYS 2064` as in the mockups; the editor summary counts the stub's bytes (T-018). The
mockups' "Reference" tab (instruction reference) is not built. The "Review due" pill is still a
placeholder (T-009).

### 2026-12-12 orchestrator
Merged to main without conflicts. On main, with the local 64tass: `npm test` 698 passed, none skipped; lint, typecheck, format check and build pass. Looked at both screenshots: predictions, check messages and the keyed hint match the design. Did not re-run the Playwright test on main. ADR-0012, 0013, 0014 accepted. Done.
