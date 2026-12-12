---
id: T-041
title: Assemble and stop at the program's first instruction (or at its return)
status: done
depends: [T-006]
decisions: [ADR-0016]
---
## Goal
Stepping through a lesson program needs no knowledge of where to put a breakpoint, and the
register boxes can show what a program left behind without one.

## Scope
Found in T-030 and T-031, checked in Chromium:

- "Assemble & run, then Step" (what the lessons used to say) pauses in the KERNAL ROM (`$E5D4`,
  BASIC's input loop): the program returned within a frame. "Run to my code" is offered there but
  runs forever ("running until the CPU reaches your code"), because BASIC is waiting for input.
- After a plain Assemble & run the register boxes show BASIC's values, not the program's.

The lessons now teach "click the line number of the first instruction (or `rts`), then
Assemble & run", which works but is one more thing for a beginner to learn before the first Step.
A learner would benefit from:

- an "Assemble & step" (or a "pause at start" toggle) that launches the program and stops at the
  first instruction at `entry`, with that line highlighted;
- optionally "pause when it returns": stop on the program's final `rts` (the check machine already
  knows the return address SYS pushed);
- "Run to my code" not offered, or explained, when the program has already returned and nothing
  will reach it again.

If this lands, lessons 0.2 and 1.1 (Run) can be simplified; the other lessons' "put a breakpoint
on …" instructions stay valid.

## Acceptance
- From a fresh lesson, one button press starts the program paused on its first line. Checked in the
  browser smoke test. Lessons 0.2 and 1.1 updated to use it.

## Log

### 2026-12-12 (implementation)

Done:

- Worker (`host.ts`, `protocol.ts`): `launch` takes `start: { entry, pause }`. The host follows the
  program with one-shot Machine breakpoints at its entry and then at SYS's return address ($E147,
  measured), which free running passes through unless the learner has a breakpoint there; debugger
  moves report each instruction through `Debugger.onStep`. With `pause` the launch runs up to 10
  frames at once and stops at the entry with the new stop reason `entry` (measured: 2 frames), so
  the UI never sees "running". Every status carries `program: { entry, sp, returned }`. Back to
  before the return makes the program unfinished again; boot, reset, restore and launch forget it.
- "Pause when it returns", done as a debugger move: `runToReturn` (button **To rts** in the C64
  transport) runs to the program's final `rts` (SP two below SYS's return address, so a
  subroutine's `rts` does not stop it). It is in `KEEPS_HISTORY`, traced and undoable like the
  other moves.
- Editor: **❚▶ Step** (accessible name "Assemble & step") right of Assemble & run; same assembly,
  checks and attempt as Assemble & run. The paused note says "Your program starts here." After the
  program has returned, the off-source bar says it has finished and offers Assemble & step instead
  of "Run to my code". Transport buttons got 7 px side padding so the row with To rts still fits
  one line at the default width (measured, including "◀ Back (12)").
- Lessons 0.2 and 1.1 (Run) use Assemble & step (0.2: then To rts; 1.1: then Step, and breakpoints
  are introduced there with `tax`); the 1.1 Make hint too. `content/README.md` and
  `docs/runtime.md`, `docs/debugger.md`, `docs/architecture.md` updated.

Verified:

- `src/runtime/launch-step.test.ts` (real Machine): pause at $0810 within 3 frames and no running
  status, SYS's return address $E147, Step/Back from the start, a learner breakpoint on the entry
  still a breakpoint, plain runs and `runFrames` pass through and notice the return, To rts stops
  on the last rts with A = 7 from the subroutine, Back over the rts.
- Every UI instruction of the new 0.2 and 1.1 text clicked in Chromium (scratch Playwright
  script): 0.2 To rts shows A=$05 X=$C8 Y=$0F on `rts`; 1.1 steps lda, ldx, tax, stx, sta to rts,
  Back, ▶; breakpoint on `tax` + Assemble & run stops at $0814; Make starter pauses on `ldy #$05`.
- Browser smoke test (`smoke-debugger.mjs`): from fresh lesson 2.4, one press of Assemble & step
  pauses on `start:  ldx #$00` (stop `entry`), To rts on `rts` at $0826; after stepping past `rts`
  the bar says finished, "Run to my code" and To rts are not offered; Back re-enables To rts; the
  bar's Assemble & step pauses on the first line again.
- `npm test` (1002 passed), `npm run build`, `lint`, `typecheck`, `format:check`,
  `npm run test:browser` (passed), `node scripts/walk-lessons.mjs` (13 lessons, 0 notes).

Open:

- While paused, the editor header still overflows (T-024); the new button sits after Assemble &
  run, so it is the part cut off then (Assemble & run is clipped as before, only its shortcut).
  T-024 should include it.
- No keyboard shortcut for Assemble & step.
- "Run to my code" is hidden after the return even when the program's own interrupt handler could
  reach it: T-060.
- No ADR: the protocol additions are documented in `docs/runtime.md` like other commands.

### 2026-12-12 orchestrator
Reviewed the worker-side diff (`host.ts`, `debug.ts`, `protocol.ts`) and merged to main without
conflicts. On main: 1002 tests pass with none skipped, lint, typecheck, format check and build
pass, `npm run test:browser` passes and the lesson walk completes all 13 lessons with 0 notes.
Done. Follow-up: T-060.
