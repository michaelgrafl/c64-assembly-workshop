---
id: T-141
title: 'Raster view: the KERNAL timer interrupt is listed as a "raster interrupt"'
status: done
depends: [T-076]
decisions: []
---

## Goal

The Raster tab's event list names each interrupt by what caused it.

## Background

Found in T-127. `eventText` in `src/ui/tools/RasterTool.tsx` calls an interrupt a "raster
interrupt" when bit 0 of `$D019` is set (`e.latch & 1`). That bit is set in the frame-loop program
although the raster interrupt is not enabled in `$D01A` (nothing writes `$D01A` after boot): the
VIC-II latches it when the beam reaches the compare line either way (to be checked against
Bauer's VIC-II article, 3.12, when fixing). So in lesson 5.1's program with
`sei` taken out, the KERNAL's CIA timer interrupt shows as "line 83 raster interrupt → $FF48",
although the raster interrupt is off and the cause is CIA 1's timer. Lesson 5.1 avoids quoting the
words.

## Scope

Call it a raster interrupt only when `$D019` bit 0 and `$D01A` bit 0 are both set (the VIC-II
pulled IRQ); otherwise "interrupt" (or, if the core can tell, "CIA 1 timer interrupt"). The event
may need `$D01A` (or the CIA's ICR) recorded with it.

## Acceptance

- A test with the frame-loop program without `sei`: its interrupt is not called a raster
  interrupt. The split-screen smoke test still says "raster interrupt".

## Log

- 2026-12-13 (orchestrator): `irqName(latch)` in `src/ui/tools/RasterTool.tsx`: "raster interrupt"
  only when bits 7 and 0 of the recorded `$D019` are set, "VIC-II interrupt" for bit 7 without
  bit 0, "CIA 1 interrupt" when bit 7 is clear. Nothing new is recorded: bit 7 of `$D019` is the
  VIC-II's own "I pull IRQ" bit (the core sets it from `int_latch & int_mask`, `m6569.h`), so it
  already says whether `$D01A` allowed the source. Verified: a test on the emulator
  (`frame-budget.test.ts`): the raster program's interrupt has `$81`, the frame loop without
  `sei` has interrupts with bit 7 clear and bit 0 set on some; a unit test of the names.
  `docs/raster.md` says how an interrupt is named. Open: lesson 5.1 could now quote the list's
  words; left as it is.
- 2026-12-13 (orchestrator): done. Checked on the branch before merging: 1919 tests in 86 files,
  lint (after one fix in `RasterTool.tsx`: no `setState` in the effect body), typecheck, format
  and build ok, browser smoke passed, 41 lessons walked with 0 notes; the unit test and the emulator test pass.
