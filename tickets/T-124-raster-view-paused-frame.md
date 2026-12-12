---
id: T-124
title: 'Raster view: the current frame up to the beam while paused, sprite DMA apart'
status: todo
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
