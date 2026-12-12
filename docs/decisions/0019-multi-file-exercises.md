---
id: ADR-0019
title: An exercise is a set of files; the learner's other files are an additive field of progress version 1
status: accepted
date: 2026-12-12
decided-by: T-071 (proposal)
---
## Context
The capstone (mockup 4) splits Breakout over `main.asm`, `irq.asm`, `ball.asm` and `bricks.asm`,
and Pong and Breakout are project lessons (T-073, T-084, T-088) in which the learner keeps one set
of files for the whole project, some of them a provided library. Until now an exercise had one
file: lessons name a `starter` and a `solution`, progress stores the learner's text of that file as
`code[step]` (ADR-0013, version 1), and the check service takes that one text. The assembler already
follows `.include "file"` over a set of files (T-003, relative paths, 64tass syntax, ADR-0006) and the
debugger already keeps breakpoints and the paused line per file. What is missing is a lesson format
for several starter files, a place in progress for the learner's other files, and the editor and
check service working on the set. The owner has real progress (modules 0 to 2) in localStorage
that must keep loading, with the same meaning.

## Decision
- **Lesson format (additive).** An exercise may list more starter files, `files: [ball.asm]`
  (editable, shown as tabs after the starter in that order), and provided files,
  `library: [kernal-names.asm]` (read-only tabs after those). A multi-file reference solution maps
  each of the learner's file names to the lesson file that holds its reference version:
  `solutionFiles: { ball.asm: ball-solution.asm }`; `solution` stays the entry file's reference. A
  Modify exercise that takes Run's starter also takes Run's `files` and `library` unless it gives
  its own. The starter is the entry file: the assembler starts there (behind the BASIC stub,
  ADR-0011), and it cannot be renamed or deleted.
- **What the assembler sees.** The lesson's `.asm` files without the exercise's editable starter
  files, plus the learner's files on top. So a starter file the learner deleted is gone, a library
  file comes from the lesson, and a file the learner added can be `.include`d by name.
- **Progress stays version 1** with one optional field (ADR-0013's rule for additive changes):
  `LessonProgress.files?: { [step]: { [name]: text } }` holds the learner's editable files of an
  exercise **other than the entry file**, in tab order. `code[step]` keeps its meaning: the entry
  file's text. Missing `files[step]` means the exercise's other starter files, unchanged. When the
  learner's set equals the starters again (same names, order and text), the entry is removed, as
  `code` does today. Library files are never stored. The active tab is not stored.
- **Check requests** carry `code: string | Record<string, string>`: the entry file's text as before,
  or all the learner's editable files with the entry under the starter's name.
- **Project lessons (T-073)** keep their one set of files in the same shape (an entry text plus
  `{ name: text }` of the others) under a key of their own; T-073 chooses the key.

Details: `docs/lesson-format.md` ("Several files"), `docs/progress-format.md`.

## Consequences
- Every stored progress document of version 1 loads unchanged and means the same (migration test
  in `src/course/progress.test.ts` with a document as the owner's app wrote it). Existing lessons
  and their checks are unchanged: a lesson without `files` and `library` is a one-file exercise.
- An app built before this change drops `files` when it loads newer progress (ADR-0013's known cost
  of optional fields). There is no service worker, so an old build is not served after a deploy;
  acceptable for one learner.
- `uses` and `avoids` checks still look at the entry file only.
- Breakpoints stay per file name in their own localStorage key; renaming a file moves them.
- Export and import carry the files with the rest of progress; nothing else changes.

## Alternatives considered
- **Version 2 with `code[step]` replaced by a file map.** Cleaner shape, but the migration needs
  each lesson's starter name, which `parseProgress` does not have (it runs before lessons are
  known, and must work on an imported file), and an old app would refuse the data outright. The
  additive field keeps `code` meaning what it meant.
- **Storing the whole set (entry included) in the new field and dropping `code`.** Two places for
  the entry text during a transition, or a migration as above.
- **A multi-file solution through relative includes** (`solution: solution/main.asm` that
  `.include`s `solution/ball.asm`): no new key, but the solution would include the library as
  `../lib.asm` and show the learner different file names from their own.
