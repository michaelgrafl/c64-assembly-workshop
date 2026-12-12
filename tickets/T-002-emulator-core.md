---
id: T-002
title: Choose the C64 emulator core and wrap it behind Machine
status: done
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

### 2026-12-12 (implementation agent)
Done:
- Compared floooh/chips (zlib), VirtualC64 (MPL-2.0 core but GPL reSID, C++20, Emscripten) and
  VICE (GPL); proposed chips in ADR-0008 with the comparison.
- Vendored chips at 7ef8776 unmodified in `tools/emulator/vendor/chips/`; wrote
  `tools/emulator/c64wasm.c` (tick loop, breakpoints on SYNC, JAM detection, side-effect-free peek,
  CPU-style poke, keyboard queue, joystick, RGBA framebuffer, audio ring, snapshots) and
  `tools/emulator/build.sh` (clang + wasm-ld only, freestanding libc shim). Built
  `src/emulator/c64.wasm`: 92,391 bytes (22 KB gzipped), no imports, reproducible build.
- `src/emulator/machine.ts` (`createMachine`, `Machine`), `keyboard.ts`, `roms-node.ts`; final
  interface in `docs/architecture.md`.
- `scripts/fetch-roms.mjs` fetches the ROMs from VICE's GitHub mirror and checks SHA-1;
  `roms/README.md` lists files and checksums (cross-checked against MAME's c64 driver).

Verified (`npx vitest run src/emulator`, 15 tests, all pass under Node 24 with the real core and ROMs):
cold start shows the boot message, `38911 BASIC BYTES FREE` and `READY.`; a PRG
`lda #$00 / sta $d020 / rts` started with typed `SYS 2064` sets $D020 to 0 and returns to READY.;
`step()` advances exactly one instruction with registers, flags and cycle counts per the MCS6500
timing table (screen off, so no stolen cycles); breakpoints stop before the instruction, also
within a cycle budget; JAM is reported; snapshot/restore gives identical CPU, RAM, I/O,
framebuffer and raster after 2M cycles, also in a second machine; a raster IRQ program splits the
border at lines 100 and 200 (handler runs on the requested line, mid-line change, 100 red rows);
step into an IRQ takes 7 cycles and stacks the right return address; overlapping sprites set
$D01E and separate ones don't; `typeText` drives BASIC (`PRINT 2+3*10` → ` 32`); joystick bits
reach $DC00/$DC01 active low; audio sample rate is right. `tsc --noEmit` (strict) passes; a Vite
build of a page importing `machine.ts` emits the wasm as an asset.

Open:
- Not run in a real browser or web worker yet (T-005). The module has no host imports and no
  clock, so behaviour should be identical, but that is not tested.
- Known accuracy gaps (colour RAM upper nibble, CIA TOD/serial, VIC-II edge cases): new ticket T-012.
- `package.json`/`tsconfig.json`/Vitest setup are local only and not committed (scaffold is T-001).
- `src/emulator/index.ts` deliberately not created (T-001 adds it); it should re-export `./machine`
  and `./keyboard`, not `./roms-node` (Node-only).

### 2026-12-12 orchestrator
Merged to main. Added `src/emulator/index.ts` exports and the `fetch-roms` / `build:wasm` npm scripts, ran Prettier. On main: `npm test` 29 passed (15 emulator tests against the real core), typecheck, lint, build pass. No ROM bytes in the tree. ADR-0008 accepted. Not verified: browser / web worker use (T-005), and rebuilding the wasm from source. Done.
