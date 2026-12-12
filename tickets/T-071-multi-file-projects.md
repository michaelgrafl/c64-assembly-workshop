---
id: T-071
title: Multi-file projects: file tabs in the editor and `.include`
status: todo
depends: [T-005, T-006]
decisions: [ADR-0006, ADR-0011]
---

## Goal

A learner can split a program over several files, as the capstone mockup shows (`main.asm`, `irq.asm`, `ball.asm`, `bricks.asm`).

## Scope

- Editor: file tabs; add, rename and delete a file; the learner's files are saved per exercise
  in progress (ADR-0013, with a version bump or an additive field) and included in export/import.
- Assembler: `.include "file"` (64tass syntax) over the learner's files, if not there yet;
  diagnostics, the address/bytes gutter, breakpoints, the paused line and the trace name the
  right file and line, and the editor switches to the file where the CPU stopped.
- Lessons can give several starter files, some read-only (a provided library).
- "Copy for AI chat" includes every file.
- The 64tass cross-check (T-013) gets include cases.

## Acceptance

- A two-file program with a subroutine in the second file assembles, runs, and stops at a
  breakpoint in the second file with that file shown. Browser smoke test.
- Files survive a reload and an export/import round trip.
- Existing single-file lessons look and behave as before.

## Log
