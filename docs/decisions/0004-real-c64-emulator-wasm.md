---
id: ADR-0004
title: A real, complete C64 emulator compiled to WebAssembly
status: accepted
date: 2026-12-12
decided-by: user (requirement); core choice open, owned by T-002
---
## Context
Wrong code must fail the way it does on hardware: a bad jump crashes, a missing interrupt
acknowledge hangs, a stray write corrupts the screen. From module 7 the course depends on raster
timing.

## Decision
The app embeds a complete C64 emulator (6510, VIC-II, SID, both CIAs, real ROMs), not a simulation
of lesson behaviour. It must be accurate enough for raster interrupts, sprites and sprite collisions
on a PAL machine. It runs as WebAssembly in a web worker and under Node, behind the `Machine`
interface in `docs/architecture.md`.

Which core is **not yet decided**. T-002 evaluates candidates and proposes one in a follow-up ADR.

## Consequences
- We need ROM images (ADR-0007).
- The core's licence constrains the project's licence if the app is ever published.

## Alternatives considered
Writing our own emulator: far too much work for the accuracy needed.
