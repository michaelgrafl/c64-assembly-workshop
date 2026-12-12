---
id: ADR-0015
title: The review queue schedules with five Leitner boxes on calendar days, six questions a session
status: accepted
date: 2026-12-12
decided-by: T-009 (proposal)
---
## Context
The design (docs/design.md, "Spaced recall") asks for a short review queue of opcode, flag and
address questions, weighted towards past mistakes, on a fixed rule-based schedule. ADR-0001 rules
out an LLM: the queue can only reuse the questions written into each lesson's `review` bank. There
is one learner, who works in sessions of an hour or two, a few times a week. The schedule must be
easy to explain on screen, deterministic, testable without a real clock, and stored in the progress
document (ADR-0013).

## Decision
- **Leitner boxes.** Each review question is a card in box 1 to 5. A card enters box 1, due at
  once, when its lesson is complete (`lessonComplete`). A right answer moves it up one box (at
  most 5) and makes it due again after that box's interval: box 2 in 2 days, box 3 in 4, box 4 in
  8, box 5 in 16. A wrong answer puts it back in box 1, due the next day.
- **Calendar days, not hours.** Due dates are local calendar days (`"2026-12-14"`), so a question
  due "tomorrow" is due all of tomorrow, whatever time the learner sat down today.
- **Sessions.** A session asks at most 6 due questions (`SESSION_SIZE`): lowest box first (missed
  and new questions), then the longest overdue, then course order. The learner can skip a question
  (it stays due) or end the session at any time; nothing forces a review.
- **Pure core.** `src/course/review.ts` computes everything from the stored state, the lessons and
  a `now` passed in by the caller. The state is `Progress.review.cards`, keyed
  `<lesson id>/<question id>`, with box, due day, right and wrong counts and the last day answered.
  Lessons whose questions were never asked need no stored state.
- **Fluent.** The course map calls an instruction or landmark fluent when every review question of
  the lesson that introduces it is in box 3 or higher: answered right twice in a row since the last
  miss.

## Consequences
- The schedule is easy to state in two sentences and to test with fixed dates.
- Weighting towards mistakes is coarse: a missed question is asked again the next session day and
  climbs back up one box at a time. There is no per-question difficulty.
- Renaming a question id in a lesson loses its review history (the old card is ignored); say so in
  the lesson's commit.
- A learner who imports old progress with many completed lessons gets every question as due; the
  session cap spreads them over several sessions.

## Alternatives considered
- **SM-2 (SuperMemo/Anki) ease factors:** adapts per question, but needs a self-rated answer
  quality and is harder to explain; overkill for a few hundred short questions.
- **Fixed review after each lesson only:** no spacing, so nothing comes back after the lesson.
- **Timestamps with 24-hour intervals:** a question answered at 9 pm would not be due at 8 pm the
  next day; calendar days match how a learner thinks about "tomorrow".
