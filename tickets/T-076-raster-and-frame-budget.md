---
id: T-076
title: Raster view and frame budget
status: done
depends: [T-079, T-006]
decisions: [ADR-0016]
---

## Goal

The learner sees where on the screen their code runs and how much of a frame it uses.

## Scope

- Frame budget, as in mockup 4: of the 19,656 cycles of a PAL frame, how many the learner's
  code used in the last frame (code with a source line, including subroutines it calls in the
  ROM or not: decide and say), split by top-level label or by file when that is cheap.
- Raster view: the 312 lines with the visible area marked, where the program wrote to video
  registers during the frame (line and register), where a raster interrupt is set (`$D012`,
  `$D011` bit 7) and where the handler ran.
- Must not slow free running noticeably: measure and say in the Log.

## Acceptance

- Tests on the real emulator: a loop of known length reports its cycle count within a stated
  tolerance; a raster interrupt at line 100 that changes `$D021` shows at line 100.
- Browser test: both views update while a program runs.

## Log

- 2026-12-12: Implemented. The **Raster** tab in the C64 pane (one file `src/ui/tools/RasterTool.tsx`
  with its `RasterTool.css`, one line in `TOOLS`). Rules and references: `docs/raster.md`.
  - **The core changed** (`tools/emulator/c64wasm.c`, rebuilt `src/emulator/c64.wasm` with
    `sh tools/emulator/build.sh`, system clang 23.1.5 and wasm-ld; before the change the build
    reproduced the committed wasm byte for byte). Only a TypeScript-side recording could not see
    free running, so the core tags every cycle while recording is on: `Machine.recordFrames(map)`
    and `lastFrame()`. Nothing of it is in snapshots (size unchanged); restore and cold start reset
    it.
  - Decided, **what counts as your code**: instructions with a source line, plus subroutines
    outside the program it called with `jsr`, until they return (the orchestrator's leaning). One
    number, "your code uses 510 of 19 656 cycles (2.6%)"; the ROM calls are their own hatched
    segment and legend entry. Interrupts are not your code unless they run your code (your
    handler counts, marked as in an interrupt); `jmp $ea31` leaves your code. Cycles the VIC-II
    stole are "VIC-II" whoever ran, so a loop of known length shows its instruction cycles
    exactly (tolerance 0).
  - **Split by part**: top-level code labels that no branch goes to (a branch target is a loop or
    condition inside a routine, branches reach 128 bytes); the first part is the first
    instruction's label or "(start)". By label, not by file (labels are unique across files; the
    tooltip names the file). Lesson 4.5: "(start)" and "plot". Also counted per frame: how often
    each code label ran ("work 1×, loop 100×").
  - **Idle wait**: a backward loop of at most 8 instructions of only loads, compares, `bit`,
    `and`/`ora`/`eor`, `nop`, branches and `jmp` changes nothing and can only end when memory
    changes under it; its cycles are "waiting", not budget. Module 5's first lesson shows as: with
    the wait, `work 1×` and 2.6%; without it, the label runs dozens of times and the budget is
    full (tested).
  - **The view** in about 496 x 280: on the left the frame map, 63 cycles x 312 lines at the
    tool's full height (one line per pixel or blended), with line numbers, bars for the app's
    picture (15-286) and the 25 text rows (51-250), dashed lines for the raster interrupt lines in
    force (only while enabled in `$D01A`), triangles where interrupts were taken, white dots for
    writes to VIC-II registers at their line and cycle, the beam while paused, and a hover line
    saying what ran in a cell. On the right: the budget bar and legend (parts, ROM calls,
    waiting, KERNAL interrupt, VIC-II, other), the lines your code ran on, the interrupt lines
    and where they were set, label counts, then every event (interrupt, rti, register write with
    a name for the common registers).
  - Protocol: `recordFrames { map | null }`, `lastFrame`, status `frameSerial` (null while off);
    both commands in `KEEPS_HISTORY`. The tab turns recording on in an effect and off in its
    cleanup, and fetches a frame per new serial, one request at a time.
  - **Measured cost** (Node, CPU time for 100 frames of the frame-loop program, min / median of
    40 interleaved runs, i5-3210M at load about 2.5): core before 437 / 498 ms, new core with the
    tab closed 431 / 496 ms (no measurable difference), tab open 447 / 510 ms (3-4%). In the
    browser the smoke runs 200 frames flat out in the worker with the tab closed and open and
    requires open < 1.5x closed (first run: 1677 ms closed, 1210 ms open; the machine is loaded,
    so these wall times are noise-dominated).
  - Verified against Bauer's VIC-II article (cited in `frame-budget.test.ts`) and the emulator:
    19 656 cycles a frame (cycles between two line-0 starts); display window 51-250 (border at
    pixel rows 50 and 251); 25 bad lines stealing 1 000-1 075 cycles, the first on line $33, none
    with DEN off; `$D011` bit 7 + `$D012`: an interrupt at line 300 is taken on line 300.
    Measured on the way: after boot `$D011` bit 7 is set, so writing 100 to `$D012` alone sets
    line 356 until `and #$7f` clears it (the view shows that intermediate line; asserted).
  - Acceptance: `frame-budget.test.ts` (real emulator): the frame loop's work is exactly 504
    cycles, the wait is idle, the label ran once; a raster interrupt at line 100 that writes
    `$D021` has its interrupt and its write on line 100; plus ROM calls, programMap's wait and part
    rules, recording off records nothing and leaves snapshots alone. `RasterTool.test.tsx`
    (jsdom): recording on at mount and off at unmount, budget and event texts.
    `scripts/smoke-raster.mjs` (Chromium, called from `smoke-browser.mjs`): the frame loop shows
    "your code uses 510 of 19 656 cycles", "work 510", "waiting", lines 250-258, "work 1×"; the
    shown frame advances while running and the map is painted; closing the tab stops recording;
    the split-screen interrupt lists `$D021 ← $02` on line 100 and `$D021 ← $06` on line 200 with
    two interrupt marks and both interrupt lines. `smoke-tools.mjs` now expects the Raster tab
    and checks it like the others (at least 280 px, the screen and transport stay visible).
  - Screenshots at 1440 x 900: `docs/progress/T-076-raster-frame-loop.png`,
    `docs/progress/T-076-raster-interrupt.png`.
  - Docs: `docs/raster.md` (new), `docs/runtime.md`, `docs/architecture.md`,
    `tools/emulator/README.md`, `content/README.md` (how lesson text names the tab and quotes the
    budget).
  - Open: while paused the map shows the last whole frame, not the current one up to the beam;
    sprite DMA is not told apart from bad lines (both: new ticket T-124); parts merge beyond 56.
  - Final run on this branch (T-109 and T-076 together): `npm test` 1337 passed in 59 files, none
    skipped; `npm run typecheck`, `lint`, `format:check` pass; `npm run test:browser` (with
    `npm run build`) passed, 341 checks ok (raster: 200 frames 2021 ms closed, 1821 ms open);
    `node scripts/walk-lessons.mjs` 24 lessons, 0 notes.

### 2026-12-12 orchestrator

Merged to main. On main with T-076, T-109 and the project follow-ups together: 1417 tests pass
with none skipped, lint, typecheck, format check and build pass, `npm run test:browser` passes and
the lesson walk completes all 24 lessons with 0 notes. Done.
The orchestrator rebuilt `src/emulator/c64.wasm` with `sh tools/emulator/build.sh` on main: byte
for byte the committed file. Conflicts with the sprite editor (tool list, tab lists in two tests,
`docs/architecture.md`, `smoke-browser.mjs`) resolved as unions; tab order Raster, then Sprites.
Follow-ups: T-124, and T-127 (mention the raster view in module 5's text).
