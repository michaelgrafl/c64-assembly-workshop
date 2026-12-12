---
id: T-071
title: Multi-file projects: file tabs in the editor and `.include`
status: done
depends: [T-005, T-006]
decisions: [ADR-0006, ADR-0011, ADR-0013, ADR-0019]
---

## Goal

A learner can split a program over several files, as the capstone mockup shows (`main.asm`, `irq.asm`, `ball.asm`, `bricks.asm`).

## Scope

- Editor: file tabs; add, rename and delete a file; the learner's files are saved per exercise
  in progress (ADR-0013, with a version bump or an additive field) and included in export/import.
- Assembler: `.include "file"` (64tass syntax) over the learner's files, if not there yet;
  diagnostics, the address/bytes gutter, breakpoints, the paused line and the trace name the
  right file and line, and the editor switches to the file where the CPU stopped.
- Lessons can give several starter files, some read-only (a provided library).
- "Copy for AI chat" includes every file.
- The 64tass cross-check (T-013) gets include cases.

## Acceptance

- A two-file program with a subroutine in the second file assembles, runs, and stops at a
  breakpoint in the second file with that file shown. Browser smoke test.
- Files survive a reload and an export/import round trip.
- Existing single-file lessons look and behave as before.

## Log

### 2026-12-12: implemented (subagent)

**Already there:** the assembler's `.include` (relative paths, cycles and repeats rejected) with
64tass cross-check cases; the debugger's breakpoints, paused line and "follow the CPU into another
file" per file; the editor's tab strip with an add form (unused in lessons); "Copy for AI chat"
listing several files.

**Done:**

- ADR-0019 (proposed): exercise keys `files`, `library` (read-only) and `solutionFiles`; progress
  stays version 1 with an optional `LessonProgress.files[step]` (every editable file but the entry,
  in tab order; `code[step]` keeps meaning the entry's text). Check requests take
  `code: string | Record<string, string>`.
- `src/course/files.ts` (file sets, what the assembler sees, the solution's files, file-name rule);
  parse and validation in `parse.ts`; `filesFor`, `exerciseFiles`, `setFiles` and loading in
  `progress.ts`; `checkExercise`, `measurePredictions`, `assembleExercise`, `checkSolution` work on the
  set. A Modify exercise that inherits Run's starter inherits its files and library.
- Editor: tabs for the learner's files and the library (marked "read-only", CodeMirror read-only);
  add (+), rename (✎ on the open tab, or double-click) and delete (×) for every file but the entry
  and the library; breakpoints move with a renamed file and go with a deleted one; Reset to starter
  restores all files. The editor follows the CPU into the file it stops in (already in the
  debugger, now wired up). The scratchpad of a quiz-only lesson stays one file.
- "Copy for AI chat": every file of the learner's (included or not), the library marked read-only,
  never the reference solutions. The Hints tab shows a multi-file solution file by file.
- Fixture lesson `src/course/fixtures/module-2/2.90-files-fixture` (shown with `?fixtures`).
- 64tass cross-check: a lesson-shaped program in four files (a constants library before `* =`, a
  forward `jsr` into a later file, a file in a subdirectory) and two rejected cases (missing file,
  wrong capitals: 64tass "can't open file").
- Docs: `docs/lesson-format.md` ("Several files"), `docs/progress-format.md`, `docs/architecture.md`.

**Verified:**

- `npm test`: 1072 passed, none skipped (64tass built locally; `tass64.test.ts` 256 passed). New:
  `src/course/fixtures/files-fixture.test.ts` (both solutions pass, the Make starter fails and passes
  with the subroutine written in the second file, listing names the right file and line, a deleted
  starter file is gone, an added file can be included, format errors), `progress.test.ts` (a version 1
  document as the pre-T-071 app wrote it loads with the same meaning and saves back unchanged; the
  field is stored only when it differs; tab order survives export, import and a store reload;
  malformed entries dropped), `ai-export.test.ts`, `src/ui/panes/EditorPane.files.test.tsx`.
- `npm run build`, `npm run lint`, `npm run typecheck`, `npm run format:check`: pass.
- `npm run test:browser`: passes (268 ok lines). New `scripts/smoke-files.mjs` on 2.90: a
  breakpoint in `colours.asm` stops at `$0816` with that file shown while `main.asm` was on screen;
  the checks pass; the library cannot be typed into; with a fourth file added the header fits at
  1440 px and at the narrowest editor (320 px, `headerFits` now exported from `smoke-header.mjs`);
  rename and delete; a changed file survives a reload. `smoke-header.mjs` still passes.
- `node scripts/walk-lessons.mjs`: 13 lessons, 0 notes.

**Open:**

- `uses` / `avoids` look at the entry file only: T-100.
- Project lessons (T-073) choose their own progress key for their one set of files (ADR-0019).
- An app built before this change drops `files` from newer progress on load (ADR-0013's known cost
  of optional fields; no service worker serves an old build).


### 2026-12-12 orchestrator

Merged to main (T-095 clean; T-071 with one conflict in `scripts/smoke-browser.mjs`, resolved as a
union). On main with both: 1235 tests pass with none skipped, lint, typecheck, format check and
build pass, `npm run test:browser` passes and the lesson walk completes all 19 lessons with 0
notes. Done.
ADR-0019 read and accepted. Follow-up: T-100, given to the T-073 agent.
