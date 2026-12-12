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

### 2026-12-12 (T-006 integration agent)

Also found independently in T-006 (its duplicate ticket was merged into this one). Extra detail
from there:
- Measured in `src/runtime/debug.test.ts` ("Machine.step() can stop twice at one address when the
  VIC-II stalls the fetch"): about one such stop per raster line that steals cycles.
- The debugger has its own workarounds in `src/runtime/`: `stepInstruction()` in `debug.ts` skips
  1-cycle stops at an unchanged PC and SP (used by every debugger move and the protocol's `step`),
  and `MachineHost.start()` executes the instruction at a breakpoint before resuming a run. Both
  are harmless once the core is fixed (a real step then always advances at least 2 cycles, and
  executing the instruction at the breakpoint first is what the run would do anyway), so they may
  stay; remove them only together with their mention in `docs/debugger.md`.
- Acceptance from there worth keeping: with bad lines on, 4000 raw `step()` calls on a loop never
  return at an unchanged PC after 1 cycle; resuming at a breakpoint never stops at it again before
  executing it.
