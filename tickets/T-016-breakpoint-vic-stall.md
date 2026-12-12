---
id: T-016
title: Breakpoints and step() stop twice at one address when the VIC-II stalls the CPU
status: todo
depends: [T-002]
decisions: [ADR-0008, ADR-0011]
---
## Goal
A breakpoint stops once per execution of its instruction, and `Machine.step()` always executes
something.

## Scope
- Found in T-006 (measured in `src/runtime/debug.test.ts`): when the VIC-II pulls RDY low during an
  opcode fetch, the fetch cycle repeats with SYNC still high. `tick()` in `tools/emulator/c64wasm.c`
  then sees a new instruction boundary every cycle: `step()` returns after 1 cycle at the same PC,
  and a run resumed from a breakpoint stops at the same breakpoint again after 1 cycle.
- T-006 works around it outside the core: `stepInstruction()` in `src/runtime/debug.ts` skips such
  1-cycle stops, and `MachineHost.start()` executes the instruction at a breakpoint before running.
- Fix it in the core: count a boundary (and check breakpoints) only on the first SYNC cycle of an
  instruction. Rebuild `c64.wasm`, update the `Machine` docs, keep the workarounds or remove them.

## Acceptance
- With bad lines on, 4000 raw `step()` calls on a loop never return at an unchanged PC after 1
  cycle; resuming at a breakpoint never stops at it again before executing it.

## Log
