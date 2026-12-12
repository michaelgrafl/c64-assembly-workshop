---
id: T-008
title: Add "Copy for AI chat"
status: done
depends: [T-007]
decisions: [ADR-0001]
---
## Goal
One button copies everything an external AI chat needs to help with the current exercise.

## Scope
Markdown export as sketched in `docs/design.md`: lesson and task, code, assembler output, check
results, machine state, relevant memory, optional trace; options "hints only" / "just tell me".

## Acceptance
Snapshot tests of the export for a passing and a failing exercise.

## Log

### 2026-12-12 (T-008 implementation)
Done:
- `src/course/ai-export.ts`: `aiChatExport(input)`, a pure function (no DOM) that builds the
  Markdown, and `exerciseExportInput(...)`, which gathers its input from the lesson, the learner's
  code, their progress and the latest `CheckResponse`. The text opens with the chosen instruction
  ("Hints only", the default: hints and questions, no corrected code; or "Just tell me"), then
  describes the setup (the assembler takes a 64tass subset; the program runs on an emulated PAL C64
  behind `10 SYS 2064` and is started with RUN). After that come the lesson and the task text of the
  current step, every file the program is assembled from, assembler messages with the line quoted,
  each check (PASS / FAIL with its message), the hints already revealed, registers and flags, the
  memory of failing `memory`/`unchanged` checks (rows with the problem only, at most 3 per check
  and 9 in all, low nibble only where the checks mask it, with the bytes as they were before for
  `unchanged`), an optional trace (the last 16 instructions) and "## My question". Outside a lesson
  the lesson and check sections are left out. It never includes the reference solution or hints
  the learner has not revealed.
- `CheckResponse.end` (`src/course/check-service.ts`): the check run's end state (64 KB, registers)
  and its start memory, so the export can show the memory the failing checks saw. Results of code
  changed since the run are marked as such and their machine state is left out. Results restored
  after a reload are marked "may have changed".
- The machine state comes from the visible C64 instead when the learner paused it inside their
  program (breakpoint, step, Pause): it is read through the existing `read` command.
- UI: `src/ui/course/CopyForAi.tsx` in the Hints tab's "Ask elsewhere" slot, with the two options
  and a trace checkbox that only shows when a trace is passed in (none is yet, see T-019). It
  copies with `navigator.clipboard.writeText`. If the browser has no clipboard API (an insecure
  context) or refuses, it shows the text in a read-only, pre-selected textarea for copying by hand.
- Docs: `docs/architecture.md` ("Copy for AI chat (T-008)", `CheckResponse.end`).

Verified:
- Snapshot tests (`src/course/ai-export.test.ts`, file snapshots in
  `src/course/__snapshots__/ai-export/`), run on the real emulator: failing (2.4 Make starter, one
  hint revealed), passing (2.4 Make reference solution), an assembly error ("Just tell me"), and no
  lesson (free workbench with a trace). Rule tests: no solution or unrevealed hints, no trace
  section without a trace, stale and reloaded results, included files, and a 300-line program with
  10 failing checks over 100-byte ranges (9 memory rows, under 4 000 characters besides the code).
- `CoursePane.test.tsx`: copy in both modes, a refused clipboard and a missing clipboard API both
  fall back to the textarea.
- `npm run test:browser`, extended. On the failing 2.4 Make attempt it opens Hints, presses the
  button, reads the clipboard (with clipboard permissions granted) and checks the content, then
  makes `writeText` reject and checks the fallback text. The clipboard text in Chromium is
  byte-identical to the Node snapshot `failing.md`.
- `npm test` (587 passed, 125 skipped: the 64tass cross-check, as 64tass is not built in this
  worktree), `npm run build`, `lint`, `typecheck`, `format:check`.

Open:
- No trace is passed yet; the debugger (T-006) is being built in parallel. Wiring it in is T-019.
- The paused-machine state path is not covered by a test, because T-006's pause UI has not landed.
  It reads 64 KB from the worker before writing the clipboard. Chromium accepts that. Safari may
  refuse a clipboard write after an await, and then the manual fallback shows.
- The app has no free-workbench mode yet (the Workbench always shows a lesson). The export
  handles it (`lesson: null`, `startedWith`), but no UI uses that path.
- Code blocks carry no line numbers. Assembler messages quote the line instead, so the code can be
  copied back.

### 2026-12-12 orchestrator
Merged to main (two export-list conflicts, kept both sides). Core tests, lint, typecheck, format check and build pass; the only failures are the two known `App.test.tsx` ones waiting for T-021. Read the example export for lesson 2.4: complete and self-contained. Browser test not re-run on main. Done.
