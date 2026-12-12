---
id: T-022
title: Make clear that the paused C64 picture is mid-frame
status: todo
depends: [T-006]
decisions: []
---
## Goal
A learner who pauses or steps understands why the screen does not yet show what their program
wrote.

## Scope
- Seen in T-006 (`docs/progress/T-006-debugger.png`): paused in lesson 2.4 after the first loop,
  `$0400-$0427` holds the balls but the canvas does not show them. The picture is the framebuffer as
  the VIC-II has drawn it so far: lines above the current raster line are from this frame, the rest
  from the previous one (to be verified in the emulator before writing it in the UI).
- Options: mark the current raster line on the canvas while paused (needs `raster()` in the status),
  and/or a one-line caption under the screen with "Frame finishes the picture".

## Acceptance
- Paused mid-frame, the C64 pane shows where the VIC-II is and says what that means; checked in the
  browser smoke test.

## Log
