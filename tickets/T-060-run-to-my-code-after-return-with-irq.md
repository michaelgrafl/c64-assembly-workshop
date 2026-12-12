---
id: T-060
title: Offer "Run to my code" after the program returned when its own interrupt handler can reach it
status: done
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

### 2026-12-12 (implementation)

Decided:

- How to tell: the worker reports a **hook** in every status (`program.hook: { vector, address }`):
  the first of the vectors $0314 (IRQ), $0318 (NMI), $FFFE, $FFFA (read as the CPU sees them, so
  the hardware vectors count only when RAM is banked in) that points to an instruction of the
  program (the `setSource` addresses). After the return, with a hook, the editor's bar says so
  ("Your program has returned to BASIC, but the IRQ vector ($0314) still points to your code at
  $0837 (irq), so it runs again at the next interrupt.") and offers Run to my code besides
  Assemble & step. Without a hook it stays as T-041 left it. BRK ($0316) is not counted.
- To rts stays off after the return (its `rts` has run). No "run to the end of this interrupt"
  move: after a free-running stop inside a handler the worker cannot tell where that interrupt's
  stack frame is, so it could not be offered reliably; Step to the `jmp $ea31`/`$ea81`, then Run to
  my code, does the same job. No new worker command, so `KEEPS_HISTORY` is unchanged.

Done: `HOOK_VECTORS` and `hook` in `host.ts`, `Debugger.hasSource` in `debug.ts`, `ProgramHook`
in `protocol.ts`, `OffSource.hook` (with the label) in `useDebugger.ts`, the bar in
`EditorPane.tsx`. `docs/debugger.md` (new section "Interrupt handlers") and `docs/runtime.md`.
MachinePane untouched.

Verified:

- `src/runtime/irq-hook.test.ts` (real Machine, 8 tests): the boot values of $0314/$0316/$0318
  ($EA31, $FE66, $FE47) and $FFFA/$FFFC/$FFFE ($FE43, $FCE2, $FF48) and the bytes of the KERNAL's
  IRQ entry at $FF48 (jmp ($0316) for BRK, else jmp ($0314)), as "Mapping the Commodore 64"
  (locations 788-793, 65530-65535) says. A program that hooks $0314, chains to $EA31 and returns:
  hook reported, handler keeps running after the return, Run to my code stops at `irq`, Step,
  Over on `jmp $ea31` (one instruction, into the KERNAL), Run to my code again reaches the next
  entry, Back, To rts refused; a breakpoint in the handler stops free running twice (a frame apart)
  and stops a move. A raster interrupt at line $80 that returns: entered with the beam on line $80,
  $D019 bit 0 set on entry and cleared by `sta $d019`, next entry less than a frame later at the
  same line. No hook for a program that leaves the vectors alone; the hook shows up mid-program.
- Browser (`scripts/smoke-interrupts.mjs`, run by `npm run test:browser`): the raster program
  typed into lesson 2.4: after the return, paused in the KERNAL, the bar text and Run to my code,
  which stops on `irq:` at raster line 128; Step; a breakpoint on `inc $d020` stops Run twice; To
  rts disabled. A frame loop that never returns: Assemble & step pauses on `start:`, Step, a
  breakpoint in the loop stops Run once a frame (X = 0, 1, 2), Pause after running lands in the loop
  (or the ROM, then Run to my code is offered), three Steps work and are undoable, To rts offered.
  Nothing was broken there, so no fix and no ticket.
- `npm test` 1023 passed, none skipped; lint, typecheck, format:check, build pass;
  `npm run test:browser` passed (twice for the new part: a first version of the script waited on
  the summary text, which still showed the previous breakpoint, and read X too early; it now waits
  for the machine to stop somewhere new); `node scripts/walk-lessons.mjs`: 13 lessons, 0 notes.

Open:

- For a frame-loop program, To rts is offered but runs until Pause (it never returns); the status
  line says it is waiting. Left as is.
- A hook found only via a vector pointing exactly at an instruction with a source line; a vector
  into the middle of the program's data is not counted (deliberately).

### 2026-12-12 orchestrator

Merged to main; one conflict in `scripts/smoke-browser.mjs`, resolved as a union. On main: 1046
tests pass with none skipped, lint, typecheck, format check and build pass, `npm run test:browser`
(with the interrupt and frame-loop checks) passes and the lesson walk completes all 13 lessons with
0 notes. Done. Open, for module 5's author to know: in a frame-loop program To rts is offered but
runs until Pause.
