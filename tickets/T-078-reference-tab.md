---
id: T-078
title: Reference tab in the course pane
status: done
depends: [T-007]
decisions: []
---

## Goal

The mockups' Reference tab: the learner looks up an instruction or an address without leaving the lesson.

## Scope

- Instructions: for each of the 56 documented 6502 instructions, what it does in one sentence,
  its addressing modes with bytes and cycles, and the flags it changes. Bytes, modes and opcodes
  come from the assembler's own table; cycles and flags from a cited reference, tested against
  the emulator.
- Memory: the landmarks from `src/course/modules.ts` and the lessons' `introduces`.
- Search box. Items the learner has not met yet are shown dimmed, with the lesson that
  introduces them.
- Clicking an instruction name in the editor's hover or the lesson text may open it (optional).

## Acceptance

- A test measures every documented instruction's cycle count and flag changes in the emulator
  against the reference table (page-crossing and branch-taken cases included).
- Browser test: search for `adc`, see its modes.

## Log

- 2026-12-13: The implementing agent stopped on a rate limit with the work committed but for
  three small changes (the timing test made faster, the project smoke's tab list, the
  screenshot) and no Log. The orchestrator finished it.
  - **What is there:** `src/reference/` (pure TS): `timing.ts`, cycles and flags of the 56
    instructions from masswerk.at's "6502 Instruction Set" (cited in the file); `text.ts`, the
    one-sentence descriptions; `index.ts`, entries built from the assembler's `OPCODES` and
    `MODE_SIZE`, the landmarks of `src/course/modules.ts`, which lesson introduces each, and the
    search. `src/ui/reference/ReferenceTab.tsx` and the Reference tab in `CoursePane.tsx` (also in
    project lessons: Brief, Hints, Reference, Notes). An instruction name in the lesson text opens
    its entry (`Markdown.tsx`).
  - **Verified:** `timing.test.ts` runs every instruction in every mode in the emulator and
    compares cycles (page crossings and branches taken included) and flag changes with the table.
    `scripts/smoke-reference.mjs`: search `adc` and see its modes; `adc` is dimmed and names
    lesson 3.1 while `lda` is not; `$D020` is found; no horizontal scrolling at 1440 px; `sta`
    clicked in the lesson text opens its entry. In the worktree: the reference and course-pane
    tests (114) pass, typecheck, lint and format pass. Screenshot looked at:
    `docs/progress/T-078-reference.png`.
  - **Open:** opening the Reference from the editor's hover (optional in the ticket) is not done.
- 2026-12-13 (orchestrator): merged into `main`. Full check run on `main`: `npm test` 1672 passed
  in 80 files, none skipped; lint, typecheck, format:check, build pass; browser smoke passed;
  28 lessons walked, 0 notes. Done.
