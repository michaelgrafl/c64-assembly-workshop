---
id: T-060
title: Offer "Run to my code" after the program returned when its own interrupt handler can reach it
status: todo
depends: [T-041]
decisions: [ADR-0016]
---
## Goal
A learner whose program installs an interrupt handler (raster interrupts, module 7) and returns to
BASIC can still get the debugger into that handler from the ROM.

## Scope
Found in T-041. Once the launched program has returned to BASIC (`status.program.returned`), the
editor's bar no longer offers "Run to my code" (BASIC waits for input, so in modules 0 to 2 nothing
would reach the program again, and the move ran forever). A program that points the IRQ vector
(`$0314/$0315`) or the NMI vector into its own code and then returns is reached again 50 times a
second; for it, "Run to my code" is useful after the return.

- Decide how to tell: for example, offer it after the return when `$0314/$0315` or `$0318/$0319`
  point to an address with a source line, or always offer it with a note when the program has
  returned. Verify the vectors against a cited reference ("Mapping the Commodore 64") and in the
  emulator.
- A breakpoint in the handler already works after the return; this is only about the bar.

## Acceptance
- A test program that installs a raster interrupt and returns: after the return, paused in the
  KERNAL, "Run to my code" is offered and stops in the handler. Checked in the browser.

## Log
