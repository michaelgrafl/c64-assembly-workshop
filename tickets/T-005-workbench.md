---
id: T-005
title: Build the workbench: editor, assemble and run, live machine view
status: todo
depends: [T-001, T-002, T-003]
decisions: [ADR-0005]
---
## Goal
The editor and C64 panes work: type assembly, press Assemble & run, see it on the emulator.

## Scope
- CodeMirror 6 editor with 6502 syntax highlighting, inline diagnostics, and a gutter showing
  address and bytes from the listing. Multiple files as tabs.
- The emulator in a web worker, drawn to a canvas at 50 Hz with sound; keyboard and joystick input.
- Transport: run, pause, reset, step, step frame, speed.
- Registers and flags (changed values highlighted), memory view with highlighted writes, watch list,
  stack view.

## Acceptance
- The lesson 2.3 program from `design/mockups/1-lesson.html` assembles, runs and fills the top row.
- Pausing shows registers and memory consistent with the machine.
- Component tests for the editor gutter and the memory view; a browser smoke test of assemble-and-run.

## Log
