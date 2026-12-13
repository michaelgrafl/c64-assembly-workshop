---
id: T-124
title: 'Raster view: the current frame up to the beam while paused, sprite DMA apart'
status: done
depends: [T-076]
decisions: [ADR-0016]
---

## Goal

A learner who steps through a frame loop or an interrupt handler sees, in the Raster tab, the
cycles of the current frame so far, not only the last whole frame.

## Background

Found in T-076. The Raster tab (docs/raster.md) shows the last whole frame recorded. While paused
mid-frame, the core already holds the current frame's tags up to the beam (`rec_tags` in
`tools/emulator/c64wasm.c`), but `lastFrame` returns only the finished one. The "VIC-II" class also
lumps sprite DMA in with bad lines; module 6 (sprites) could use the difference.

## Scope

- While paused: draw the current frame up to the beam over the last one (dimmed below the beam),
  like "Show the beam" does for the picture (T-022). A `currentFrame` command or a flag on
  `lastFrame`; mind Back (ADR-0016: read-only commands go in `KEEPS_HISTORY`).
- Tell sprite DMA cycles apart from bad lines (the core knows which unit pulled BA).

## Acceptance

- Paused after Step in a frame loop, the map shows this frame's cycles above the beam.
- A program with sprites on shows their stolen cycles as their own class, tested on the emulator.

## Log

- 2026-12-13 (orchestrator):
  - **Core** (`tools/emulator/c64wasm.c`, `c64.wasm` rebuilt, 99 446 bytes): a stalled cycle is
    tagged `REC_SPRITE` (5) when it is in cycles 55 to 62 or 0 to 10 of its line and `REC_STOLEN`
    in cycles 12 to 54. Measured first: with no sprite on, every stolen cycle of a frame is in 12
    to 54 (25 lines of 43); with 8 sprites on 21 lines, 19 more per line, all in the other range.
    New exports for the frame being recorded (`c64w_rec_cur_*`, `c64w_rec_beam`).
  - **Machine / protocol:** `TAG_SPRITE`, `Machine.currentFrame()` (a `FrameRecord` with `upTo`,
    the beam as an index into `tags`; its events are this frame's so far, then the frame
    before's from the beam on), command `currentFrame`, in `KEEPS_HISTORY` (ADR-0016).
    `Budget.sprites`; `Budget.stolen` is bad lines only.
  - **Raster tab:** while paused it fetches `currentFrame` whenever the CPU has moved and draws
    it, the part below the beam at 40% colour; the marks follow; the hover line adds "(the frame
    before)" there; a note says the budget and the list are still the last whole frame's. The
    legend has "bad lines" and "sprites" where it had "VIC-II".
  - **Verified:** `frame-budget.test.ts`: the sprite class (1075 bad-line cycles with and
    without sprites, 21 × 19 sprite cycles, the cycle ranges, the budget still sums to 19 656);
    `currentFrame` after 1000 steps in a patched loop (every cycle of the new loop lies in the
    stretch the beam passed, the rest is the frame before, `lastFrame` unchanged). Browser
    (`smoke-raster.mjs`): running, no `upTo`; paused, the map ends on the beam's line; after Step
    it has grown by exactly the instruction's cycles.
  - **Open:** the budget and the event list do not follow the paused frame; the sprite class is
    told by the cycle of the line, which is right for this core's timing but not a general rule
    for a line where a bad line is delayed.
- 2026-12-13 (orchestrator): done. Checked on the branch before merging: 1919 tests in 86 files,
  lint (after one fix in `RasterTool.tsx`: no `setState` in the effect body), typecheck, format
  and build ok, browser smoke passed, 41 lessons walked with 0 notes; the emulator tests and the browser smoke pass.
