---
id: T-006
title: Add the debugger: breakpoints, line highlight, step back
status: todo
depends: [T-005]
decisions: []
---
## Goal
Source-level debugging as in `design/screenshots/2-debug-tutor.png`.

## Scope
Breakpoints from the editor gutter, current-line highlight via `addressToLine`, step over, step back
(snapshot ring buffer), an execution trace, per-line cycle counts, a "paused here" inline note
describing the pending instruction.

## Acceptance
Stepping the 2.4 program stops on `bne` with X = 0 and Z set; step back restores the previous state.

## Log
