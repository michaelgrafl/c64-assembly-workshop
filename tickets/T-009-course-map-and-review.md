---
id: T-009
title: Build the course map and the review queue
status: done
depends: [T-007]
decisions: [ADR-0001]
---
## Goal
The page in `design/screenshots/3-course-map.png`.

## Scope
Module grid with progress, instruction and memory-landmark coverage, and a rule-based spaced review
queue fed by question banks in the lesson files.

## Acceptance
Scheduling rules are unit-tested; the map reflects stored progress.

## Log

### 2026-12-12: implemented (T-009 agent)
Done:
- Review queue: `src/course/review.ts`, pure, clock passed in. Five Leitner boxes on local calendar
  days: a question enters box 1, due at once, when its lesson is complete; right moves it up a box
  (due in 2/4/8/16 days), wrong puts it in box 1 (due tomorrow). Sessions take at most 6 due
  questions, lowest box first, then longest overdue, then course order. ADR-0015 (proposed).
- State in `Progress.review.cards` (optional field, version stays 1, `cleanReview` drops bad cards).
- Map data: `src/course/modules.ts` (all 11 modules + Pong milestone, and 16 memory landmarks; the
  planned ones checked against the vendored chips source, $0314 against the KERNAL ROM). New
  optional front-matter key `introduces: { instructions, addresses }`, filled in for the 13 lessons.
- `src/course/map.ts`: module status, instruction/landmark coverage (introduced = lesson complete;
  fluent = every review question of that lesson in box ≥ 3), "where you slow down" (exercises with
  ≥ 3 check runs, review questions missed most often; facts only, no advice).
- UI: `CourseMap.tsx` rewritten after the mockup (module grid with lesson links, review queue,
  instruction grid, landmarks, slow spots, export/import kept); `ReviewPage.tsx` at `#/review`
  (choices or typed answer, Skip, End review, summary); top bar "Review due" pill is real and links
  to the review.

Verified:
- Unit tests: `review.test.ts` (boxes, intervals, session order and cap, determinism, old documents
  without review state, export/import, malformed cards), `map.test.ts`, `modules.test.ts`
  (introduced instructions vs. the assembler listing of every lesson's .asm files, text mentions,
  landmarks, KERNAL $0314), `CourseMap.test.tsx` (map reflects stored progress; a full review
  session in jsdom; skip and end).
- Browser: `node scripts/smoke-browser.mjs --map-only --map-screenshots` passes in headless Chromium
  (seeded progress → module states, coverage, due count, pill, slow spots; a 5-question session from
  the pill, first wrong; stored boxes; reload). Screenshots `docs/progress/T-009-map.png`,
  `docs/progress/T-009-review.png`.
- `npm run build`, `lint`, `typecheck`, `format:check` pass. `npm test`: everything passes except
  the 2 App-shell tests that fail on `main` too (lesson 0.1 crash, T-021).

Open:
- The full smoke test (without `--map-only`) stops at its first step on the 0.1 crash (T-021); its
  course section was updated for the new map but could not be run end to end.
- Until T-021 lands, a quiz-only lesson (0.1) counts as complete once opened, so its review
  questions join the queue then.
- The mockup's "Time on task" pill was not built (no stored time data).

### 2026-12-12 orchestrator
Merged to main (three conflicts, kept both sides). Core tests, lint, typecheck, format check and build pass; only the two known `App.test.tsx` failures (T-021) remain. ADR-0015 accepted. Browser test not re-run on main. Done.
