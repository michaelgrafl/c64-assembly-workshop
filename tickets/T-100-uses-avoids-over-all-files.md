---
id: T-100
title: The `uses` and `avoids` checks look at every file of the learner's, not only the entry
status: todo
depends: [T-071]
decisions: [ADR-0011, ADR-0019]
---

## Goal

Since T-071 an exercise can have several files the learner edits. `uses` and `avoids` checks still
look only at the entry file (the starter), so a learner who writes the loop in `fill.asm` fails
"your program never uses dex" although the program does. Project lessons (T-073) will hit this.

## Scope

- `uses` / `avoids` look at every editable file of the learner's (not library files, not the BASIC
  stub), and their failure details name the file and line (`fill.asm line 4 uses inx`).
- The check engine needs to know which files are the learner's: `runChecks` gets them from the
  caller (`learnerProgramFiles` in `src/course/exercise.ts`).
- Update `docs/lesson-format.md` (the `uses`/`avoids` row and "Several files").

## Acceptance

- A test with the 2.90 fixture: an instruction only in `fill.asm` satisfies `uses`, and one only in
  `fill.asm` fails `avoids` with the file named.
- Existing content tests pass unchanged.

## Log
