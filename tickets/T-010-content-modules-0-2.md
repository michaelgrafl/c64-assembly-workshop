---
id: T-010
title: Write modules 0 to 2
status: done
depends: [T-004, T-007]
decisions: [ADR-0003]
---
## Goal
The first three modules, complete and verified.

## Scope
About 12 lessons following the lesson loop in `docs/design.md`, each with predictions, checks,
hints, review questions and a reference solution.

## Acceptance
The content harness passes for every lesson. Every factual claim is checked in the emulator.

## Log

### 2026-12-12 (implementation agent)

Done:
- Plan in `content/README.md` (outline table: what each lesson introduces). 13 lessons: 0.1–0.3,
  1.1–1.4, 2.1–2.6. 2.3 and 2.4 kept their numbers and exercises; their prose Recall became quiz
  questions, and both got review banks.
- Format extensions, additive only, documented in `docs/lesson-format.md`: check kinds `text`,
  `count`, `ink` (`src/checks/spec.ts`, `evaluate.ts`, tests in `src/checks/conditions.test.ts`);
  helpers `colourText`, `screenCodeText`, `COLOUR_NAMES`; front-matter keys `quiz` (questions per
  step) and `review` (review bank for T-009), the `Question` model with `checkAnswer` /
  `answerText` in `src/course/questions.ts` (tests in `questions.test.ts`); a lesson with a quiz
  may omit `exercises` (0.1). `Lesson` gained `quiz` and `review` (always set by the parser).
- Content harness additions: every lesson needs at least 3 review questions, and every question's
  shown answer must pass its own `checkAnswer`.
- `src/course/facts-modules-0-2.test.ts` checks the C64 claims of the lesson text against the
  emulator and ROMs: glyphs of every screen code named, `$A0` solid and the reverse rule (`$80`,
  the reversed @, is a ROM exception), boot colours ($D020 reads $FE, colour RAM all light blue),
  empty rows 0 and 12, `$0002` = 0, A/X/Y = 0 at SYS, border colour kept after return, READY.
  printed over the 2.6 picture, flag behaviour of loads/stores/inc/dex/cpx, transfers, and the
  assembler's `missing-hash` / `bad-addressing-mode` / instruction sizes / low-byte-first.
- Reference facts (memory map, free zero page $FB–$FE, colour names, cycle counts, compare
  flags) checked against C64-Wiki, sta.c64.org and masswerk; the lessons cite those pages.

Verified: `npm test` (all files pass), `npm run build`, `npm run lint`, `npm run typecheck`,
`npm run format:check`.

Open:
- T-021: the UI must show quiz questions and allow a lesson without exercises (T-007 predates the
  keys). T-020: colour names in existing memory/unchanged messages.
- Quiz and review answers are not machine-measured; they restate facts cited or tested above.

### 2026-12-12 orchestrator
Merged to main (one conflict in `src/course/index.ts`, kept both export sets). With the local 64tass: the content harness and all core tests pass; lint, typecheck, format check and build pass. Read lesson 0.3 in full: sound. **Main is red until T-021 lands:** `src/ui/App.test.tsx` fails (2 tests) and the app throws "lesson 0.1 has no exercise" on start, because the course pane (T-007) predates quiz-only lessons. Done as content.
