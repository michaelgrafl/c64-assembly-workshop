---
id: T-061
title: Over on an instruction that is not a jsr runs on instead of stopping after it
status: todo
depends: [T-006]
decisions: [ADR-0016]
---
## Goal
Over behaves like Step on every instruction except `jsr`, as `docs/debugger.md` says.

## Scope
Found in T-040. `Debugger.start('over')` (`src/runtime/debug.ts`) sets a return goal only when the
instruction at the PC is a `jsr` ($20). On any other instruction the goal is never reached: the
move runs until a breakpoint, or goes on in real time (measured: paused on `sta $0400,x` in lesson
2.3's `row.asm` with no breakpoints, Over returned `null`, the status said `goal: 'over'`, and the
CPU was soon in BASIC's input loop at $E5CF). With a breakpoint in a loop, Over on a plain
instruction goes once round the loop.

Likely fix: in `advance`, treat `over` without `ret` like `into` (one instruction, interrupts in
one go). Add a test next to the existing Over tests in `debug.test.ts`.

## Acceptance
- Over on `sta`, `inx`, a branch, and so on stops after that one instruction, with or without
  breakpoints. Over on `jsr` is unchanged. Covered by a test on the real emulator.

## Log
