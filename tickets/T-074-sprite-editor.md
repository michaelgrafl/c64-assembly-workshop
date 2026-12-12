---
id: T-074
title: Sprite editor
status: todo
depends: [T-079]
decisions: []
---

## Goal

The learner draws a sprite and gets the bytes for their program, and can see the sprites the running program has.

## Scope

- A 24 x 21 grid, hires and multicolour (double-wide pixels, the three colour sources named as
  the VIC-II names them), draw / erase / clear / invert / shift by a pixel.
- Output as 63 `.byte` values (plus the 64th padding byte) in 64tass syntax, copy to clipboard
  and insert at the cursor; paste bytes back in to edit an existing sprite.
- Live view: for each of the 8 sprites, on/off, position (with the 9th X bit), colour, pointer
  and picture, read from the machine (`$D000`-`$D02E`, the pointers at the end of screen RAM).
- The learner's drawings are saved with progress.

## Acceptance

- Tests: grid to bytes and back for hires and multicolour, against a sprite displayed in the
  emulator (the frame shows the drawn pixels).
- The live view matches the machine in a browser test with a program that shows a sprite.

## Log
