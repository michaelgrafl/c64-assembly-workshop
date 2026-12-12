---
id: T-006
title: Add the debugger: breakpoints, line highlight, step back
status: review
depends: [T-005]
decisions: [ADR-0009, ADR-0011]
---
## Goal
Source-level debugging as in `design/screenshots/2-debug-tutor.png`.

## Scope
Breakpoints from the editor gutter, current-line highlight via `addressToLine`, step over, step back
(snapshot ring buffer), an execution trace, per-line cycle counts, a "paused here" inline note
describing the pending instruction.

## Acceptance
Stepping the 2.4 program stops on `bne` with X = 0 and Z set; step back restores the previous state.

## Log

### 2026-12-12 (implementation agent)

Done:
- Machine side in the worker, `src/runtime/debug.ts` (ADR-0011, proposed; docs/debugger.md):
  moves `stepInto` / `stepOver` / `runToSource` execute one instruction at a time and check their
  goal; up to 3 frames of cycles at once, then real time (Pause stops it). Step runs interrupts in
  one go (recognised from the stack); Over runs a `jsr` until PC = return address and SP is back.
  Step back: per-move reverse diff of the 256 KB snapshot (≈30 bytes per step), max 1000 moves /
  16 MB, cleared by Run, Assemble & run, Reset, typing, joystick, memory writes (any command not in
  `KEEPS_HISTORY`). Trace of the last 256 instructions with registers and measured cycles.
- Protocol (additive): `setSource`, `stepInto`, `stepOver`, `runToSource`, `stepBack`, `trace`;
  status `debug`; `step` and `stepFrame` are undoable; `step` skips VIC-II stall stops.
- UI, `src/ui/debugger/`: breakpoint gutter (click line number or F9; faded when the line has no
  code; persisted), paused-line highlight, "paused here" note (what changed, what the instruction
  will do), cycles column, off-source bar with "Run to my code", stale-code bar, Over / Back (n) /
  Frame buttons, last-move cycles, Trace tab.
- Cycle table checked against the emulator for all 151 opcodes, with and without page crossing,
  branches taken / not taken / across a page (`cycles.test.ts`). Note predictions checked against
  the emulator instruction by instruction (`explain.test.ts`, incl. the NMOS `jmp ($xxFF)` wrap).

Verified: `npm test` (514 passed, 125 skipped), `npm run build`, `lint`, `typecheck`, `format:check`,
`npm run test:browser` (all checks pass, incl. the new debugger part in
`scripts/smoke-debugger.mjs`: breakpoint on `bne colour`, Run 38 times, Step to bne with X = $00
and Z set, note "Z = 1 → the branch is not taken", Step to rts, Back restores CPU and colour RAM
exactly, Back to the stop and then disabled, trace, Step out of the program into ROM, Run to my
code + Pause). Screenshot: `docs/progress/T-006-debugger.png`.

Found and worked around: a VIC-II stall during an opcode fetch makes `Machine.step()` return after
1 cycle without executing, and makes a breakpoint fire twice (measured). Core fix: T-016.

Open: T-016 (core fix for the above), T-017 (paused picture is mid-frame: the 2.4 screenshot does
not show the balls yet), T-018 (`smoke-browser.mjs --dev` times out, also before T-006). The note
does not compute `adc`/`sbc` in decimal mode. No keyboard shortcuts for Step/Over (F-keys may go
to the C64 with T-014).
