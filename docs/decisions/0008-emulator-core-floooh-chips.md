---
id: ADR-0008
title: Use floooh/chips as the C64 core, built to WebAssembly with plain clang
status: accepted
date: 2026-12-12
decided-by: orchestrator, on the T-002 evaluation; the user may overturn it
---
## Context
ADR-0004 requires a complete C64 emulator in WebAssembly, behind the `Machine` interface, that runs
identically under Node and in a web worker, and is accurate enough on a PAL machine for raster
interrupts, sprites and sprite collisions. The debugger and the checks need memory and register
access, single-stepping, breakpoints and full snapshots. No Emscripten is installed and system
packages may not be installed; clang 23 and wasm-ld are available.

Candidates, checked on 2026-12-12 from their repositories:

| | floooh/chips | VirtualC64 (Dirk Hoffmann) | VICE |
|---|---|---|---|
| Licence | zlib (permissive) | Core MPL-2.0, CPU (Peddle) MIT, but its SID is reSID: GPL-2.0+; app GPL-3.0 | GPL-2.0+ |
| State | Active; VIC-II fixes merged Nov 2026 (sprite crunch, raster IRQ timing, sprite DMA) | Active (commit Nov 2026), v5 | Active, reference emulator |
| Code | ~8k lines of header-only C99 for CPU, CIA, VIC-II, SID, system | ~250 C++20 files, worker thread, sockets, ~7 MB of sources | Very large C codebase, autotools, many host dependencies |
| Accuracy | Cycle-stepped ("tick") design, one call per PHI2 cycle. CPU and CIA pass the Lorenz test suite 2.15; CIA/IRQ VICE tests mostly green. VIC-II: badlines, raster IRQs, sprites, sprite-sprite and sprite-background collisions emulated; known failures in edge-case VICE VIC-II tests (border opening, exact horizontal split offsets, some DMA-delay tests). No CIA TOD clock, no CIA serial port. | Cycle-exact design, reputed to be among the most accurate; no published test results found, not measured here | The reference (x64sc: cycle-based, pixel-accurate VIC-II) |
| WASM build | clang `--target=wasm32` + wasm-ld, no libc needed (a 50-line shim) | Emscripten required (C++ runtime, threads); the vc64web port (GPL-3.0) shows it can be done | Emscripten port exists but heavy |
| WASM size | 92 KB (23 KB gzipped) | Several MB expected (not built) | Several MB |
| Debug access | Full state is a plain C struct; per-tick pin access gives exact instruction boundaries (SYNC pin) for step and breakpoints; built-in snapshot save/load | Rich debugger API, snapshots | Monitor, snapshots |
| Determinism | No threads, no clock: same output for the same input | Emulator runs its own thread | Host timing integrated |

Other emulators found (c64js MIT, JSIDPlay2, JaC64, Breadbox/Jet64) are either JavaScript/Java,
copyleft, or not documented as accurate enough; none beat the two finalists.

## Decision
Use **floooh/chips** (`systems/c64.h` with `m6502`, `m6526`, `m6569`, `m6581`), pinned at commit
`7ef8776f637a6424ac615da64de6b968b06de791` and vendored unmodified in `tools/emulator/vendor/chips/`
with its licence.

- `tools/emulator/c64wasm.c` wraps the core: its own tick loop (cycle counter, frame counter,
  breakpoint check on SYNC, JAM detection), side-effect-free memory reads, CPU-style writes,
  keyboard queue, joystick, RGBA framebuffer, audio ring buffer and snapshots.
- `tools/emulator/build.sh` builds `src/emulator/c64.wasm` with clang and wasm-ld only
  (`-ffreestanding -nostdlib`, a tiny libc shim in `tools/emulator/libc/`). The `.wasm` is committed;
  everyday development needs no C toolchain. The module has no imports.
- `src/emulator/machine.ts` implements `createMachine` and `Machine` (see `docs/architecture.md`).
- ROMs are loaded at runtime (ADR-0007); chips does not embed ROMs.

Main reason: it is permissively licensed and accurate where the course needs it (cycle-exact CPU
and CIAs, raster interrupts, sprites and collisions, verified by the T-002 tests), and it is small,
deterministic and buildable with the tools already installed. VirtualC64 may well be more accurate in
VIC-II edge cases, but its SID makes the combined work GPL, it needs Emscripten and a threaded runtime,
and it is roughly two orders of magnitude bigger.

## Consequences
- The app may keep any licence; the zlib notice must stay with the vendored source.
- Known divergences from a real PAL C64, all outside the planned curriculum (follow-up T-012):
  colour RAM reads return the stored byte instead of open-bus upper bits; no CIA TOD clock or
  serial port; VIC-II edge cases (opening the side border, exact horizontal position of mid-line
  splits, some DMA-delay effects) differ. Lessons must not rely on these. Raster splits land on the
  right line, and the T-002 test pins down the visible behaviour.
- The 6510 ↔ `Machine` glue is ours. Updating chips means re-vendoring, rebuilding the `.wasm` and
  re-running the emulator tests.
- Snapshots are 256 KB (RAM, chip state, framebuffer, ROM copies). A step-back history (T-006)
  should keep a bounded ring or store deltas.
- Speed: about 170 PAL frames/s under Node 24 on the dev machine, enough for real time (50 fps)
  with headroom for checks.

## Alternatives considered
- **VirtualC64**: possibly the most accurate; rejected for licence (reSID, GPL), build weight (Emscripten,
  C++20, threads) and size. Worth revisiting only if a lesson needs a VIC-II edge case chips gets wrong.
- **VICE**: the reference, but GPL and very hard to build to WebAssembly without system packages.
- **A JavaScript emulator** (c64js and similar): not cycle-exact enough; would also need a separate
  code path for Node and the worker.
