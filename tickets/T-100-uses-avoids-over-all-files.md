---
id: T-100
title: The `uses` and `avoids` checks look at every file of the learner's, not only the entry
status: done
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

### 2026-12-12 (implementation agent)

- `runChecks` takes the learner's file names as a last optional argument (default: the entry file
  alone, so every existing caller and test behaves as before). `uses` / `avoids` collect matching
  lines from every one of those files; with more than one learner file the detail names the file
  (`fill.asm line 4 uses inx`, `rows.asm line 6 and fill.asm line 7 use rts`); with one file the
  text is unchanged (`line 6 uses inx`).
- `checkExercise` passes the names of the learner's editable files (entry, `files`, files they
  added; never library files); `checkSolution` passes the solution's entry and its other files under
  the learner's names.
- `docs/lesson-format.md`: the `uses`/`avoids` rows, the details paragraph and "Several files".
- Verified: three new tests in `src/course/fixtures/files-fixture.test.ts` on the 2.90 fixture
  (`uses inx` passes from `fill.asm`; `avoids inx` fails naming `fill.asm line 4`; the solution is
  judged under the learner's names). `npx vitest run src/course/content.test.ts src/course/fixtures
  src/checks/checks.test.ts`: 176 pass, existing content tests unchanged. typecheck, eslint and
  prettier on the changed files pass.
- Open: ADR-0019's consequence "`uses` and `avoids` still look at the entry file only" is now out of
  date; the orchestrator may note that when accepting it (I left the ADR text alone).

### 2026-12-12 orchestrator

Merged to main (conflicts with tickets built in parallel resolved as unions; see the merge commit).
On main: 1394 tests pass with none skipped, lint, typecheck, format check and build pass,
`npm run test:browser` passes and the lesson walk completes all 24 lessons with 0 notes. Done.
