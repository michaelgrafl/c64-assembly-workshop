---
id: T-021
title: Show quiz questions in the course pane
status: review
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
