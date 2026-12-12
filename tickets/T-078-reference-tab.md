---
id: T-078
title: Reference tab in the course pane
status: in-progress
depends: [T-007]
decisions: []
---

## Goal

The mockups' Reference tab: the learner looks up an instruction or an address without leaving the lesson.

## Scope

- Instructions: for each of the 56 documented 6502 instructions, what it does in one sentence,
  its addressing modes with bytes and cycles, and the flags it changes. Bytes, modes and opcodes
  come from the assembler's own table; cycles and flags from a cited reference, tested against
  the emulator.
- Memory: the landmarks from `src/course/modules.ts` and the lessons' `introduces`.
- Search box. Items the learner has not met yet are shown dimmed, with the lesson that
  introduces them.
- Clicking an instruction name in the editor's hover or the lesson text may open it (optional).

## Acceptance

- A test measures every documented instruction's cycle count and flag changes in the emulator
  against the reference table (page-crossing and branch-taken cases included).
- Browser test: search for `adc`, see its modes.

## Log
