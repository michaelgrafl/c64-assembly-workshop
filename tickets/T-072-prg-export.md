---
id: T-072
title: Export the assembled program as a `.prg` file
status: todo
depends: [T-005]
decisions: [ADR-0002, ADR-0009]
---

## Goal

The learner can download what they wrote and run it on a real C64 or in another emulator.

## Scope

- An "Export .prg" control (top bar, as in mockup 4) that downloads the assembled program with
  its two-byte load address and the BASIC `SYS` stub, so `LOAD "*",8,1` then `RUN` starts it.
- The file name comes from the lesson or project (`breakout.prg`).
- Disabled, with a reason, while the source does not assemble.

## Acceptance

- A test loads an exported file into a fresh machine the way LOAD would (bytes at the load
  address, BASIC pointers set), types RUN, and the program runs.
- The exported bytes of a lesson program equal what real 64tass produces for the same source
  (where the local 64tass build is present).

## Log
