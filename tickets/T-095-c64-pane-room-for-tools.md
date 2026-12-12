---
id: T-095
title: More room for the open tool in the C64 pane
status: todo
depends: [T-079]
decisions: []
---

## Goal

The game tools (sprite editor T-074, raster view T-076, character-set editor T-075, SID view
T-077) get enough height to be usable on a 900 px high window while the C64 is paused.

## Scope

T-079 measured the open tool's area at 1440 x 900: 267 px running, 211 px paused (the paused
note and the breakpoint condition take the rest), and about 40 px less once eight tabs wrap to a
second row at 1280 px. A 24 x 21 sprite grid with a live view, or 312 raster lines, is tight in
that. Options to weigh: a vertical splitter between the screen and the tools (remembered like the
pane widths), a smaller screen when a tool asks for room, or folding the paused note into a
tooltip. The screen, transport, registers and flags must stay visible (T-079).

## Acceptance

- At 1440 x 900 and 1280 x 900, paused, the open tool has at least a stated height; browser test.
- Nothing that exists today takes more than one click to reach.

## Log
