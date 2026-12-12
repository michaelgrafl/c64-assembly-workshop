---
id: T-109
title: 'Debugger: an "Out" move that runs to the end of the current subroutine'
status: done
depends: []
decisions: [ADR-0016]
---

## Goal

A learner who pressed **Step** on a `jsr` and is now inside the subroutine can finish it in one
move and stop on the line after the `jsr`, as most debuggers offer with "step out".

## Background

Found while writing module 4 (T-081). Over runs a whole subroutine only when pressed *on* the
`jsr`. Once inside (lesson 4.5 steps into `plot` to watch the stack), the only ways out are Step
through every remaining line or a breakpoint after the call. To rts runs to the program's *final*
`rts`, not the current subroutine's. From module 5 on, programs call `plot` and others many times,
so this will come up often.

## Scope

- A move "Out" (name to decide) in the C64 pane: runs until an `rts` (or `rti`) has returned with
  SP above its value at the start of the move, i.e. the current subroutine's frame is popped;
  breakpoints inside stop it, like Over. Undoable with Back.
- Paused note / status line wording, `docs/debugger.md` "Moves" table, a `debug.test.ts` case and a
  smoke check.
- Out of scope: lesson text (module 4 does not need it; later modules may mention it).

## Acceptance

In lesson 4.5's Run program, after Step into the second `jsr plot` and one more Step, Out stops on
`ldy #24` (line 10) with SP = `$F6`.

## Log

- 2026-12-12: Implemented.
  - Name: **Out** (a button between Over and To rts; tooltip "Finish this subroutine: run until
    its rts returns, and stop after the jsr"). Protocol command `stepOut`, move kind `out`, status
    line "last out: 61 cycles, 11 instructions", running text "running until this subroutine
    returns".
  - The move (`Debugger`, `debug.ts`): remembers SP at its start and stops after an `rts` or `rti`
    (not an interrupt entry) that leaves SP above it. It is a move like Over (ADR-0016): one
    instruction at a time with `Machine.step()`, traced, up to 3 frames at once and then in real
    time, Pause stops it, the learner's breakpoints (and their condition) stop it, and it is in
    `KEEPS_HISTORY`, so Back undoes it and it keeps the earlier history. Interrupts on the way run
    through: their `rti` brings SP back to its value before the interrupt, never above the start.
    Pressed in the main program, it runs until the program's last `rts` has returned to BASIC
    (`$E147`, SP `$F8`); said in `docs/debugger.md`.
  - Transport row: nine buttons now. At 1280 x 900 (pane 496 px) they wrapped by 19 px; the row's
    gap is 4 px (was 6) and the buttons' side padding 6 px (was 7), which leaves 15 px: one row
    up to "◀ Back (99)". With 100 or more moves to undo at 1280 px, Reset wraps to a second row
    (the row has always been allowed to wrap).
  - Docs: `docs/debugger.md` (Moves table, Back's list, protocol), `docs/runtime.md`,
    `docs/architecture.md`, `content/README.md` ("Using the debugger in lesson text": name it
    **Out**, say where it stops, and how it differs from Over and To rts).
  - Verified: `debug.test.ts` "Out (T-109)", real emulator: the acceptance (lesson 4.5's Run
    program launched as Assemble & step does; Step x3, Over, Step, Step into plot, Step; Out stops
    on `ldy #24`, line 10, SP = `$F6`; Back restores PC and SP), a breakpoint inside `plot` stops
    it, from the main program it ends at `$E147`, and from a subroutine longer than 3 frames it
    goes on in real time through the KERNAL's interrupts and stops after the `jsr`.
    `MemoryView.test.tsx`: status-line texts. Browser: `scripts/smoke-step-out.mjs` (called from
    `smoke-browser.mjs`) does the acceptance sequence by clicking, checks the paused line, SP on
    screen, "last out:", Back, and that the transport is one row inside the pane at 1440 and
    1280 px. The full runs are reported in T-076's Log (same branch).
  - Open: lesson text does not use Out yet (out of scope; module 5 on may).


### 2026-12-12 orchestrator

Merged to main. On main with T-076, T-109 and the project follow-ups together: 1417 tests pass
with none skipped, lint, typecheck, format check and build pass, `npm run test:browser` passes and
the lesson walk completes all 24 lessons with 0 notes. Done.
