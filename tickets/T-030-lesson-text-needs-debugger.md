---
id: T-030
title: Lesson text that needs the debugger before it exists
status: done
depends: [T-006]
decisions: [ADR-0003]
---
## Goal
No lesson asks the learner to do something the app cannot do.

## Scope
Found while walking modules 0–2 in the browser (T-021). These lines ask for breakpoints, the
debugger, or stepping through the learner's program. Today there is no way to set a breakpoint,
and "Assemble & run" lets the program run freely: it returns to BASIC within a frame, so Step
then steps through BASIC, not the learner's code.

- 1.1 Learn ("step through the program with **Step**"), 1.2 Learn ("with the debugger") and the
  1.2 Make hint, 2.1 Learn, 2.2 Learn and the 2.2 Make hint ("Put a breakpoint on `bcc loop`"),
  2.3 Learn/Modify ("step through the last pass": 39 Steps even with T-006), 2.4 Learn and Make
  ("The debugger will help"), 2.5 Learn.

When T-006 lands, check that each instruction works with the real debugger (e.g. "breakpoint on
`cpx`, run to the last pass" instead of stepping 39 times). Until then, or if T-006 slips, reword
them to use the memory view and the check messages.

## Log

### 2026-12-12 (T-030, content agent)

Every debugger instruction was tried in Chromium on the real app (`npm run build`, `vite preview`,
Playwright scripts outside the repo) before rewriting it. Findings:

- "Assemble & run, then Step" pauses in the KERNAL at `$E5D4` (BASIC's input loop): the program
  has already returned. "Run to my code" from there runs forever. Pause first, then Assemble &
  run: the C64 runs anyway.
- A breakpoint (click the line number; red dot) on an instruction line, then Assemble & run, stops
  before that line with it highlighted and a note ("Breakpoint. Next: lda #$02 puts $02 into
  A …"). Step then walks the program; ▶ runs on to the next stop (once per pass in a loop) or
  lets the program finish. A breakpoint on a comment, blank or `* =` line is ignored. Assemble &
  run again while paused relaunches and stops at the breakpoint again.
- The memory view highlights the bytes stored since the launch while paused at a breakpoint.

The sequence the lessons now use everywhere: "put a breakpoint on `<instruction>` (line n) and
press **Assemble & run**", then Step or ▶. 0.2 Run introduces breakpoints (on `rts`, T-031);
1.1 Run teaches the full sequence with Step and Back in three numbered steps and says why Step
without a breakpoint walks through BASIC. Later lessons refer to it.

Changed (each instruction re-run in the browser with the values it promises):

- 1.1 Run (breakpoint on `lda #$02`, Step to `rts`: A=$02, X $07→$02 at `tax`); 1.1 Make hint
  (breakpoint on `ldy #$05`).
- 1.2 Make text and hint (breakpoint on the first instruction / on `lda $02`; the note says "lda
  loads A from $0002, which holds $00").
- 2.1 Run: breakpoint on `bne loop`, ▶ per pass: X=4,3,2,1 with Z clear, then X=0, Z set, note
  "the branch is not taken".
- 2.2 Run: breakpoint on `bcc loop`, ▶ per pass: X=$31…$3A, `$0400` holds the digit just stored,
  C set on the tenth stop. Make hint: breakpoint on `rts`: Y=$1A, `$0400`=$19.
- 2.3 Run and the `x-at-end` explanation: breakpoint on `rts` (X=$28), then on `cpx #40` (first
  stop X=1; Step shows the compare and the taken branch). Stepping the last pass is not offered
  (39 presses of ▶): filed T-040.
- 2.4 Make text and hint: breakpoint on `rts`, memory view at `$D800`: `$D801`–`$D828` highlighted,
  `$D800` still `$0E` (see T-032 for the invisible cell).
- 2.5 Run: breakpoint on `lda msg,y`, five Steps back to `lda` (A=$08, Y=1).
- The 2.4 hints and Make text are quoted in the AI-export snapshots
  (`src/course/__snapshots__/ai-export/`), which were updated with `vitest -u`.

The lessons avoid relying on the paused C64 picture (T-022) and on check message wording (T-020).

New tickets: T-040 (reach a late loop pass without pressing ▶ dozens of times), T-041 (launch
paused at the first instruction / at the return; "Run to my code" after the program returned).

### 2026-12-12 orchestrator
Merged to main without conflicts. On main: 981 tests pass, lint, typecheck, format check pass, `npm run test:browser` passes and the lesson walk completes all 13 lessons with 0 notes. Done.
