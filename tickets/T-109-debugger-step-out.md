---
id: T-109
title: 'Debugger: an "Out" move that runs to the end of the current subroutine'
status: todo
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
