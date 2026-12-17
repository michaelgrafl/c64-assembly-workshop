# The raster view and frame budget

The **Raster** tab in the C64 pane (T-076) shows the last whole frame: what the CPU did in each of
its 19,656 cycles, laid out as the beam draws them, and how many of them the learner's code used.

| Where | File |
|---|---|
| Recording, per cycle, in the core | `tools/emulator/c64wasm.c` (`rec_*`), `Machine.recordFrames`, `lastFrame`, `currentFrame` |
| Protocol | `recordFrames { map }`, `lastFrame`, `currentFrame`; status `frameSerial` (`src/runtime/protocol.ts`) |
| Which addresses are the program, its parts and its wait loops; the sums | `src/runtime/frame-budget.ts` |
| The tab | `src/ui/tools/RasterTool.tsx`, `RasterTool.css` |
| Tests | `src/runtime/frame-budget.test.ts` (real emulator), `src/ui/tools/RasterTool.test.tsx`, `scripts/smoke-raster.mjs` |

## The frame (verified)

C. Bauer, "The MOS 6567/6569 video controller (VIC-II) and its application in the Commodore 64"
(1996, http://www.zimmers.net/cbmpics/cbm/c64/vic-ii.txt), checked in `frame-budget.test.ts`:

- A PAL frame (6569) is 312 lines of 63 cycles: 19,656 cycles (3.4). Measured: the cycle count
  between two starts of line 0 is 19,656 and every recorded frame has 19,656 cycles.
- The display window, the 25 text rows, is lines 51 to 250 with RSEL=1 (3.4). Measured: with the
  screen cleared, pixel rows 50 and 251 show the border colour, 51 and 250 the background. The
  app's picture shows lines 15 to 286 (`FIRST_VISIBLE_LINE`, 272 rows).
- Bad lines: when RASTER is $30-$F7, its low three bits equal YSCROLL and DEN was set in line $30,
  the VIC-II stuns the CPU for 40-43 cycles (3.5). Measured: 25 bad lines a frame, between 1,000
  and 1,075 stolen cycles, the first on line $33 (YSCROLL is 3 after boot); none with DEN
  ($D011 bit 4) off.
- `$D011` bit 7 is bit 8 of `$D012`, and writing either sets the raster interrupt line (3.2).
  Measured: an interrupt set for line 300 (`ora #$80`) is taken on line 300. After boot `$D011`
  bit 7 is set, so a program that writes 100 to `$D012` gets line 356 until it clears bit 7
  (`and #$7f`): the view shows that intermediate line.

## What it shows

- **Frame budget**: "your code uses 510 of 19 656 cycles (2.6%)", a bar split by part, and a
  legend with the rest of the frame: *waiting* (the program's idle-wait loops), *KERNAL
  interrupt*, *bad lines* and *sprites* (cycles the VIC-II stole) and *other* (BASIC, the
  KERNAL's own loops).
- **While paused** (T-124): the map shows the frame being drawn up to the beam and, dimmed below
  it, the frame before (`currentFrame`, a read-only command that keeps the Back history). The
  budget and the list stay the last whole frame's; a note says so. After a Step the map grows by
  that instruction's cycles.
- **The frame map**: 63 cycles across, 312 lines down, one cell per cycle in the colour of what the
  CPU did then (the tool's height, about 280-320 px, so each line is about one pixel; the canvas
  blends lines when it has fewer pixels than lines). On the left: line numbers, a grey bar for the
  lines the app's picture shows and an accent bar for the 25 text rows. Dashed yellow lines: the
  raster interrupt lines in force during the frame (only while the raster interrupt is enabled in
  `$D01A`). Yellow triangles: where an interrupt was taken. White dots: writes to VIC-II
  registers, at their line and cycle (hover for "line 100, cycle 43: $D021 ← $02 (background
  colour)"). A white line: the beam, while paused. Hovering a cell says what ran there.
- **The list**: the lines the program's own code ran on ("your code ran on lines 100–101,
  200–201"), the raster interrupt lines and where they were set, how often each code label ran in
  the frame ("ran: frame 1 983×, work 1×, loop 100×"), then every event: interrupts, `rti`s and
  register writes with their lines. An interrupt is named by what pulled the IRQ line (T-141,
  `irqName`): "raster interrupt" when bits 7 and 0 of `$D019` were set as the CPU took it, "VIC-II
  interrupt" for bit 7 with another source, and "CIA 1 interrupt" when bit 7 was clear (the
  KERNAL's timer). Bit 0 alone does not make it a raster interrupt: the VIC-II sets it at the
  compare line in every frame, enabled or not.
- Cycle 0 of a line is the VIC-II's (`h_count`), not the left edge of the picture.

## The rules

- **Your code** is the cycles of instructions that have a source line in the launched program,
  plus the cycles of subroutines outside the program that it called with `jsr` (the KERNAL's
  CHROUT, say) until they return. The ROM calls are one number of their own ("ROM calls",
  hatched), and part of "your code uses …". Interrupts that hit meanwhile are not your code,
  unless they run your code (your own handler: then they are, marked as in an interrupt).
  A `jmp $ea31` at the end of a handler leaves your code: the KERNAL's part is "KERNAL interrupt".
- Cycles in which the VIC-II held the CPU are **bad lines** or **sprites**, whoever was running:
  a bad line takes cycles 12 to 54 of its line, sprite fetches the cycles 55 to 62 and 0 to 10
  (measured in `frame-budget.test.ts`), so the core tells them apart by the cycle. So a loop of known
  length shows exactly its instruction cycles: the frame loop in the tests shows 504 (tolerance 0).
- **Parts**: the code from the first instruction, and from each top-level code label that no branch
  goes to, up to the next. A label a branch goes to (`loop:`, `bottom:`) is a loop or a condition
  inside a routine, since branches reach only 128 bytes, so it stays in its routine's part. The
  first part is named after the label of the first instruction, or "(start)". At most 56 parts
  (the 56th takes the rest). Parts are named by label, not by file: labels are unique across an
  exercise's files, and the tooltip names the file.
- **Waiting**: a loop that ends in a backward branch or `jmp`, at most 8 instructions, made only of
  loads, compares, `bit`, `and`/`ora`/`eor`, `nop`, branches and `jmp` (no store, no `jsr`, no
  `inx`/`dex`). Such a loop changes nothing; it can only end when memory changes under it: the
  raster register, a flag an interrupt sets, a key. Its cycles are idle time, not budget. A delay
  loop (`dex`/`bne`) is work. `jmp *` waits.
  Module 5's point shows directly: with the wait the loop's label runs once a frame and the
  budget is a few percent; without it the label runs dozens or thousands of times and the
  budget is full.

## Cost

The core records only while the tab is open (`recordFrames` with a map; the tab's cleanup sends
`null`). Off, it costs one test per cycle. Measured on the development machine (i5-3210M, Node,
CPU time for 100 frames of the frame-loop program, min / median of 40 interleaved runs, load
about 2.5): the core before T-076 437 / 498 ms, with T-076 and recording off 431 / 496 ms (no
measurable difference), recording on 447 / 510 ms (3-4% more). That is about 5 ms of work per
20 ms frame either way. In the browser, `scripts/smoke-raster.mjs` runs 200 frames flat
out in the worker with the tab closed and open and checks that open is not more than 1.5x slower.
While the tab is open the tool fetches the last frame (19,656 bytes of tags plus events) about 10
times a second, after the statuses the pane receives.

## While paused

The map shows the frame in progress up to the beam, and the frame before it below the beam, dimmed
(T-124). The budget and the list of events are still the last whole frame's; a note says so.
