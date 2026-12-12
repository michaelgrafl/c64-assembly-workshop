---
id: T-015
title: Highlight memory writes, not only changed values
status: done
depends: [T-005]
decisions: [ADR-0008]
---
## Goal
The memory view highlights every byte the program stored to, even when it stored the value that
was already there.

## Scope
- T-005 highlights bytes whose value differs from the moment the last run or step began (the host
  compares with a 64 KB copy). A store of an equal value is invisible, which can mislead a learner
  ("my `sta` did nothing").
- Add write tracking to the core (a 64 KB dirty map set on CPU writes, cleared on demand), expose it
  on `Machine`, carry it in the status `changed` mask, and keep the value-change highlight as a
  second style if it is still useful.

## Acceptance
- Storing `$20` into a screen cell that holds `$20` is highlighted after the run.
- Test in Node and checked in the browser smoke test.

## Log

### 2026-12-12 (implementation agent)

Done:
- Core (`tools/emulator/c64wasm.c`, no vendored change): a 64 KB `written` map set in the wrapper's
  tick loop on every CPU write cycle (RW low, CPU address). Exports `c64w_written`,
  `c64w_clear_written`. Debugger state like breakpoints: not in snapshots (snapshot bytes are
  unchanged by it), cleared by cold start and restore.
- `Machine.written(addr, length)` and `Machine.clearWritten()`. `write()`/`loadPrg()` are not CPU
  stores and are not tracked.
- Status `changed` now holds `MEM_WRITTEN` (1, the CPU stored, any value) or `MEM_CHANGED` (2,
  value differs without a store: I/O registers, host writes) or 0. The host clears the map at every
  rebase (run, step, launch, boot, restore). Truthy values still mean "highlight", and 1 still means
  what the watch list and existing tests expect.
- Memory view: `w` (existing highlight) for stored-to bytes, new `chg` style (same colour, dotted
  underline, no background) for changed-without-a-store; the tooltip says which. Kept the second
  style because without it I/O registers like $D012 would look as if the program wrote them.

Verified:
- `src/emulator/written.test.ts` (real core, Node): `LDA #$20 / STA $07E7` into a cell holding $20
  marks $07E7 and not $07E6; INC and stores to I/O ($D020) are tracked, host writes and the loaded
  program are not; clear/restore/reset empty the map; snapshots are identical whatever it holds.
- `src/runtime/host.test.ts`: after a launched run the stored-to cell is `MEM_WRITTEN` with value
  $20, $D012 is `MEM_CHANGED`, and a step starts a fresh comparison.
- `src/ui/machine/MemoryView.test.tsx`: classes and tooltips for both styles.
- `npm run test:browser`: storing $20 into $04FF (already $20) is highlighted after the run, its
  unwritten blank neighbour is not.
- Speed (Node, 500 frames of a store loop, process CPU time; the machine was loaded by other agents,
  load average 7-11, so runs vary between ~120 and ~200 fps): best of 15-20 runs 206 fps before,
  199 after T-014, 194 after T-015; medians about 125-140 for all three. No difference measurable
  above the noise. Browser smoke: 3.3x real time before T-015 and 2.7x after, in runs under the same
  varying load. Before any change, with less load: 183-189 fps.
- `npm test`, `npm run build`, `lint`, `typecheck`, `format:check` pass.

Open:
- The stack view still highlights any non-zero `changed` the same way (it is outside this ticket);
  a clean speed measurement on an idle machine would firm up the "no slowdown" claim.

### 2026-12-12 orchestrator
Merged to main without conflicts. Core tests, lint, typecheck, format check and build pass (the only failures are the two known `App.test.tsx` ones waiting for T-021). Own key matrix in the wrapper instead of chips `kbd_key_down`: accepted. Speed not re-measured on an idle machine. Done.
