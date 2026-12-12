---
id: T-021
title: Show quiz questions in the course pane
status: todo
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
