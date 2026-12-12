---
id: T-016
title: Breakpoints and step() repeat when the VIC-II stalls an opcode fetch
status: done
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

### 2026-12-12
- Root cause: chips' `m6502_tick()` returns its pins unchanged while RDY holds it on a read, so a
  stalled opcode fetch shows SYNC with the same address on every stolen cycle, and `tick()` in
  `c64wasm.c` treated each one as a new instruction boundary. Fix in the wrapper only (no vendored
  patch): a tick whose incoming pins have RW and RDY both set is a repeat; on SYNC it is neither a
  breakpoint stop nor the end of a step. The stall is read from `sys.pins`, which is in `c64_t`, so
  snapshots need no new state (format unchanged, still version 2). Rebuilt `c64.wasm` (the unchanged
  source first rebuilt byte-identical).
- New `src/emulator/stall.test.ts` (10 tests): a breakpoint on the `dex` of a 12 800-pass `sei`
  loop stops exactly 12 800 times (before the fix: 13 531), every loop instruction counted exactly
  (stalls on later cycles included), the same with 8 sprites (sprite DMA; before: 14 146 / 14 035 /
  93 instead of 12 800 / 12 800 / 50); stepping the loop takes exactly 25 752 steps (before:
  27 257, with sprites 28 376), each at least the instruction's own cycles, each step's cycle
  count matches the VIC-II's raster cycle counter, and the steps add up to a plain run's cycles;
  with CIA timer IRQs (period 997, drifting against the raster) a step stops at the interrupted
  address and the next one runs the entry (7 cycles plus any stolen), with the interrupted address
  pushed, also when the entry is stalled; a snapshot taken one cycle into a stalled fetch restores
  to `atBoundary` at that instruction, steps it with the right total cycles, and does not refire its
  breakpoint. Before the fix 7 of the first 8 tests failed.
- Removed the workaround in `src/checks/runner.ts`; `checks.test.ts` "counts executions" passes.
- Documented in `docs/architecture.md` (Machine notes).
- `npm test` passes apart from the two known `src/ui/App.test.tsx` failures; `npm run build`,
  `lint`, `typecheck`, `format:check` pass. Speed under Node (200 frames, best of runs, load average
  ~5 on 4 cores): 204 fps before, 196 fps after, within the noise of this loaded machine.
- Open: the step tests take a few seconds each (25 000 steps); they set a 60 s timeout.

### 2026-12-12 orchestrator
Merged to main without conflicts. On main: 920 tests pass including the 10 new stall tests; the only failures are the two known `App.test.tsx` ones (T-021). Lint, typecheck, format check pass. Done.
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
