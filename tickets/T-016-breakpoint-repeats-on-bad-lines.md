---
id: T-016
title: Breakpoints and step() repeat when the VIC-II stalls an opcode fetch
status: todo
depends: [T-002]
decisions: [ADR-0008]
---
## Goal
A breakpoint fires once per execution of the instruction, and `step()` always executes exactly one
instruction (or the interrupt entry).

## Problem
Found in T-004. When the VIC-II halts the CPU (RDY low on a bad line) during an opcode fetch, the
fetch cycle repeats with SYNC still set, and `tick()` in `tools/emulator/` reports each repeat as a
new fetch of the same address. Measured with a breakpoint on the `dex` of a loop that runs it
12 800 times (`sei`, so no interrupts): counting stops gave 13 066, and of the first 12 901 stops,
645 came exactly 1 cycle after the previous one at the same PC, e.g. at raster line 67, cycles 13,
14, 15, … (line 67 is a bad line with the default YSCROLL of 3). Likewise `step()` from such a stop
returns after 1 cycle without executing anything.

`src/checks/runner.ts` works around it (a step that advanced 1 cycle and is still at the same PC
is treated as not executed). The debugger (T-006) would show it as a step that does nothing, or a
breakpoint hit twice.

## Scope
- In the wasm wrapper, report a breakpoint / end a step only on the first cycle of an opcode fetch
  (e.g. ignore SYNC while RDY holds the CPU, or compare with the previous tick's SYNC and address).
- A machine test: breakpoint in a loop that runs across bad lines counts exactly one stop per
  iteration; `step()` always advances at least 2 cycles.
- Then remove the workaround in `src/checks/runner.ts` (keep its test).

## Acceptance
The new machine test passes, and `src/checks/checks.test.ts` "counts executions" still passes
without the workaround.

## Log
