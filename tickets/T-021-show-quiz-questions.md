---
id: T-021
title: Show quiz questions in the course pane
status: done
depends: [T-007]
decisions: [ADR-0011]
---
## Goal
The quiz questions that T-010 added to the lesson format appear in the lesson, and lessons without
exercises (0.1) can be completed.

## Scope
- Render `lesson.quiz[step]` at the end of that step's text: a number or text input, or buttons for
  `choices`; judge with `checkAnswer`, show `answerText` and `explain` after an answer
  (`src/course/questions.ts`, `docs/lesson-format.md`, "Questions").
- A lesson with no exercises (`lesson.exercises` empty) counts as done when its quiz is answered.
- Recall questions are worth storing in progress, like predictions.

T-007 was built in parallel with T-010 against the format before these keys existed. The review
bank (`lesson.review`) belongs to T-009.

## Acceptance
Lesson 0.1 can be completed in the browser; Recall questions of 0.2 show and are judged.

## Log

### 2026-12-12 (T-021 implementation)

Done:

- Main no longer crashes: `exerciseStepFor` returns `null` for a lesson without exercises.
- Quiz (`src/ui/course/Quiz.tsx`): `lesson.quiz[step]` at the end of the step's text, one question at
  a time, judged with `checkAnswer` on Check/Enter or a choice click, with `answerText` and
  `explain` once settled. A wrong answer can be retried; after one wrong try "show the answer". An
  answer in the wrong notation (`$05` for "in decimal") is not judged and costs no try. A step's
  Continue waits until its questions are settled (right or shown).
- Progress (ADR-0013, optional fields, version kept): `quiz` (per question: answer, tries, right,
  revealed; the text being typed is saved too) and `scratch`. `lessonComplete` now also needs every
  quiz question settled, so a lesson without exercises is complete when its quiz is. Documented in
  `docs/progress-format.md`.
- Workbench in a lesson with nothing to run (0.1): the editor is a scratchpad (`scratch.asm`, kept
  per lesson, starter shows `lda #40` / `#$28` / `#%00101000`), assembled and run like an exercise,
  never checked. Other lessons are unchanged: Recall/Learn/Predict show the next exercise's program.
- No lesson can crash the shell: `LessonBoundary` around each course-pane tab (the step bar, other
  tabs, editor and C64 keep working) and one around the Workbench's lesson as a last resort.
  `src/ui/AllLessons.test.tsx` opens every lesson through `<App>` and renders every step and tab,
  before and after answering.
- Markdown tables styled (the pane had no table CSS); the 0.1 nibble table became 4 columns × 8
  rows (it was 12 columns wide and hid 3–8 behind "…").
- Content: typo-level fixes in 0.1, 1.2, 2.1, 2.2, 2.3, 2.4 (incl. 2.2 "N is set too" → "N
  changes too", 2.1 "bne looks at the flags of the instruction just before it"). Larger problems
  filed as T-030 (text needs the debugger), T-031 (register boxes show BASIC's values after the
  return), T-032 (other content fixes).
- `scripts/walk-lessons.mjs`: walks and completes every lesson in Chromium, screenshots each step,
  and flags content wider than the course pane or unrendered Markdown.

Verified: `npm test` (709 passed, 125 skipped: the 64tass cross-check, no local 64tass), `npm run
build`, `lint`, `typecheck`, `format:check`, `npm run test:browser` (extended: a fresh profile
opens 0.1 with the scratchpad; 0.1 completed with a wrong try, a wrong-notation answer, a revealed
answer and a reload that keeps answers and typed text; the scratchpad runs and its gutter shows
`A9 28` three times; 0.2 Recall judged, Continue gated; 2.3/2.4 Recall answered). The walk script
completed all 13 lessons in the browser (every quiz answer judged right, every reference solution
passes, no page errors, nothing wider than the pane after the table fix). Screenshot:
`docs/progress/T-021-quiz.png`.

Open: branched before T-008/T-009/T-014/T-015 were merged into main. Merging needs conflict
resolution in the Hints tab (CoursePane) and wherever T-009 uses `lessonComplete`/progress. The
review bank (`lesson.review`) is untouched (T-009).

### 2026-12-12 (merge into main's line: T-008, T-009, T-014, T-015)

Merged `t3/lesson-quiz-progress` into a branch from `main` (b53697a), on `t3/merge-lesson-quiz-progress`.

Conflicts and how they were resolved:

- `src/ui/panes/CoursePane.tsx`: T-021's `HintsTab` (early return for a lesson with nothing to
  run) with T-008's `CopyForAi` in place of the placeholder slot, after that check, so `exStep` is
  never null there.
- **Copy for AI chat in 0.1: hidden.** The export describes a stuck exercise (task, checks,
  results); the scratchpad has none of those, and its no-lesson path ("outside a lesson") would
  misdescribe the learner's situation. The Hints tab of a quiz-only lesson says the button appears
  in lessons where you write a program. Tested in `CoursePane.test.tsx` (absent in 0.1, present
  in 2.4's Recall for the next exercise) and in the browser smoke test.
- `src/ui/panes/CoursePane.test.tsx`: union of both sides (the `within` import), plus the two
  tests above.
- `src/ui/styles/app.css`: union (T-009's review/copy styles, then T-021's table, quiz and
  boundary styles); no selector clashes.
- `docs/architecture.md`: T-021's UI wiring bullets with the Hints tab naming the real button, then
  T-008's section, noting the button is not in quiz-only lessons.
- `scripts/smoke-browser.mjs`: union. T-009's `workbench()`/`course()`/`mapAndReview()` structure
  with T-021's fresh-profile 0.1 check at the top of `workbench()`; T-021's quiz sections and
  T-008's Copy section both kept; the map check now looks at module 0 (0.1) and module 2 (2.3,
  2.4) on T-009's map (T-021 checked the old lesson list); the top bar check counts the lessons
  on the map (main expected "2 / 2 lessons", which no longer held). `--map-only` kept as a quick
  run. One check added: 0.1's Hints tab has no Copy button.

Made to work together:

- Stricter `lessonComplete` (quiz settled) vs T-009: kept the rule, fixed the seeds. The
  `completed`/`complete` helpers of `review.test.ts`, `map.test.ts` and `CourseMap.test.tsx` now
  also answer every quiz question; the smoke test's seeded 0.3 and 1.1 carry quiz answers read
  from their front matter. New test: passed exercises with an unanswered quiz put nothing in the
  review queue. `docs/progress-format.md` says so in the review rule.
- Progress format: version stays 1; `review`, `quiz`, `scratch` all optional. New test: a document
  with all three round-trips through export/import, and one without any of them loads.

Verified (fresh clone setup: `npm install`, `fetch-roms`, `browser:install`, 64tass built):
`npm test` 938 passed, 0 failed, 0 skipped (64tass cross-check ran); `npm run typecheck`, `lint`,
`format:check`, `build` clean; `npm run test:browser` passed from a fresh profile without flags
(0.1 quiz and scratchpad, 0.2 Recall, 2.3 and 2.4 with checks, hints and Copy for AI chat, map,
seeded review session, no page errors), and `--map-only` passed too; `node
scripts/walk-lessons.mjs` completed all 13 lessons with 0 notes. Separately, one unseeded
fresh-profile session in Chromium: 0.1's Hints tab without the button; 0.1 completed through its
quiz; its 5 review questions became due (pill and map); a review session answered them; 2.4 Make
starter showed failing checks, a hint and copied a 2829-character export; no page errors.

Open: the debugger merge (T-006) touches `Workbench.tsx` and `smoke-browser.mjs` as well; this
merge left `Workbench.tsx` as T-021 wrote it (no conflict) and kept the smoke script a union.

### 2026-12-12 orchestrator
Integration branch merged to main without conflicts. On main, with local 64tass: `npm test` 948 passed, 0 failed, 0 skipped; lint, typecheck, format check, build pass. The start-up crash is gone. Browser test not yet re-run on main (planned after the debugger lands). Done.
