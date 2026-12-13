---
id: T-012
title: Close or fence off the known emulator accuracy gaps
status: done
depends: [T-002]
decisions: [ADR-0004, ADR-0008]
---
## Goal
Wrong code should fail as on a real PAL C64. ADR-0008 lists places where the chips core differs.
Fix the ones a learner can plausibly hit, and make sure no lesson depends on the others.

## Scope
- Colour RAM ($D800-$DBFF): the CPU reads back the full stored byte. On hardware only the low
  nibble is stored and the upper nibble is open bus, so `lda $d800 / cmp #5` behaves differently.
  Decide (with a cited reference) what upper bits to return, and fix it in `tools/emulator/c64wasm.c`
  or upstream.
- CIA time-of-day clock ($DC08-$DC0B, $DD08-$DD0B) and serial port are not emulated. Either
  implement them or note in the lesson-writing guide that lessons must not use them.
- VIC-II edge cases chips fails in the VICE test suite (side border opening, exact horizontal
  offset of mid-line colour splits, some DMA-delay tests): add a lesson-writing rule, and consider
  sending fixes upstream.

## Acceptance
- A test per fixed gap, verified against a cited reference.
- The lesson-writing guide (or lesson format docs) lists the remaining gaps.

## Log

- 2026-12-13 (orchestrator):
  - **Colour RAM fixed.** `tools/emulator/c64wasm.c`: after each `_c64_tick`, a CPU access to
    `$D800`–`$DBFF` (same condition as the core's) keeps only the low nibble in the cell, and a
    read gets the upper nibble as 1s (`color_ram_read`); the side-effect-free read and the host
    write do the same. The vendored chips source is untouched. Reference: "Mapping the Commodore
    64", 55296–56319 (the upper bits are not the cell's; mask with AND 15). A real machine shows
    bus leftovers there (VICE takes them from the VIC-II's last fetch); the core has no such
    value at hand, so the choice is 1s: deterministic, like the unused bits of `$D020`, and never
    equal to the bare colour number, so `lda $d800` / `cmp #5` fails. `c64.wasm` rebuilt with
    `sh tools/emulator/build.sh` (99 201 bytes).
  - **Followed from it:** lesson 1.4's predictions are `$F7` and `$FE` and its text says "1s in
    this emulator"; lesson 3.4's prediction is `$F4` and its explanation says to mask a colour
    read back; `facts-modules-0-2.test.ts` expects `$FE` at `$D800` after boot.
  - **Not implemented, fenced off:** the CIA time-of-day clocks and serial ports, and the VIC-II
    edge cases of ADR-0008. `content/README.md` has a section "What the emulator does not do"
    with the rule for each. Nothing was sent upstream.
  - **Verified:** `machine.test.ts`, "known gaps of the core": `$A5` stored reads back `$F5` for
    the CPU and for `read()`, `cmp #5` leaves Z clear, a host write keeps 4 bits; the TOD
    registers of both CIAs do not change in 60 frames. First attempt broke most of the suite (it
    looked at the pins before the CPU's tick); after the fix only the three colour RAM
    expectations above failed.
  - **Open:** the upper nibble is a stand-in, not what any one real machine shows.
- 2026-12-13 (orchestrator): done. Checked on the branch before merging: 1919 tests in 86 files,
  lint (after one fix in `RasterTool.tsx`: no `setState` in the effect body), typecheck, format
  and build ok, browser smoke passed, 41 lessons walked with 0 notes; the emulator tests pass; the gaps left are listed in content/README.md.
