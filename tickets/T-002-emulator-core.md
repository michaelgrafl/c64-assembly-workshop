---
id: T-002
title: Choose the C64 emulator core and wrap it behind Machine
status: todo
depends: []
decisions: [ADR-0004, ADR-0007]
---
## Goal
A real C64 emulator running as WebAssembly under Node, behind the `Machine` interface, with the
choice of core recorded as an ADR.

## Scope
- Evaluate candidate cores (at least floooh/chips and a VICE-based build; look for others). Criteria:
  accuracy (cycle-exact VIC-II, sprites, collisions, CIA timers, SID), licence, build effort without
  system packages, WASM size, and whether it can expose memory, registers, single-stepping,
  breakpoints and full snapshots.
- Write the choice up as a new ADR (`status: proposed`) with the comparison.
- Build the core to WebAssembly with a project-local toolchain. Commit the build recipe and the
  built `.wasm`, so everyday development needs no C toolchain.
- Implement `createMachine` and `Machine` in `src/emulator/`. Finalise the interface in
  `docs/architecture.md`.
- ROMs: `roms/README.md` with expected files and checksums, and a `scripts/fetch-roms` setup script.

## Acceptance
Vitest tests, running under Node against the real core, prove:
- Cold start reaches the BASIC prompt: screen RAM shows `READY.` and `38911 BASIC BYTES FREE`.
- A hand-assembled PRG (`lda #$00 / sta $d020 / rts`) loaded and started with `SYS` sets `$D020`.
- `step()` executes exactly one instruction; registers and the cycle count change as documented.
- A breakpoint stops execution at the given address.
- `snapshot()` then `restore()` reproduces identical state after running the same number of cycles.
- A raster interrupt test: a small program that changes the border colour at a fixed raster line
  produces the expected split in the framebuffer.
- Typing through `typeText` and joystick input reach the machine.

## Log
