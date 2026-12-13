---
id: T-075
title: Character-set editor
status: done
depends: [T-079]
decisions: []
---

## Goal

The learner draws custom characters (bricks, a ball, a paddle end) and gets the bytes for their program.

## Scope

- An 8 x 8 grid per character, a strip of the characters being edited, starting from the ROM
  character set's shapes; hires and multicolour text mode.
- Output as `.byte` rows in 64tass syntax; copy, insert, paste back in.
- Live view of the character set the VIC-II currently uses (`$D018`), with screen codes.
- Saved with progress.

## Acceptance

- Tests: grid to bytes and back; a custom character shown by a program in the emulator has the
  drawn pixels in the frame.
- Browser test of the live view after a program switches the character set.

## Log

- 2026-12-12: Implemented. Results of the final run are in the entry below.
  - **Where:** `src/ui/tools/charset/` (`model.ts` pure, `CharsetTool.tsx` the component), one
    line in `TOOLS`: `{ id: 'charset', title: 'Characters', Component: CharsetTool }`.
  - **Shared with the sprite editor** (moved, not copied, into `src/ui/tools/shared/`; the sprite
    editor's behaviour, its 32 tests and `smoke-sprites.mjs` unchanged): `bits.ts` (pixels of rows
    of bytes, hires and bit pairs, invert, wrap-round shifts, by a `Shape`), `source.ts` (number
    formats, `labelFor(name, kind)`, `assemblePasted` through our assembler), `vic.ts`
    (`VIC_REGS`, `CIA2_PORTS`, `vicBank`, `vicSeesCharRom`), `colours.ts` (`C64_COLOURS`),
    `PixelGrid.tsx` (grid with click/drag/right-button erase/keyboard cursor, and the edit
    buttons), `parts.tsx` (view switch, drawing picker, pens with preview colours, copy/insert
    with their messages), `useDrawingList.ts` (a list of drawings in progress with 50-step Undo).
    `sprites/model.ts` keeps its exports as thin wrappers. CSS: `.pixgrid` and `.drawpick` are the
    shared classes (were `.spritegrid` base rules and `.spritepick`).
  - **Reading what the VIC-II sees:** a new read-only worker command `readVic` (`protocol.ts`,
    `host.ts`, in `KEEPS_HISTORY`) and `Machine.readVic(addr, length)`: RAM, except the character
    ROM at $1000-$1FFF and $9000-$9FFF, as chips' `mem_vic` maps it. The ROM bytes come from the
    image the machine was started with (`c64w_rom_buffer`), so nothing is embedded (ADR-0007).
    This handles the T-121 trap fully for this tool (ROM at $1000/$1800/$9000, and RAM under I/O
    or the ROMs in banks 2 and 3); the sprite editor still marks it (T-121 can now use `readVic`).
  - **Picking characters:** a set is a list of edited characters by screen code. An empty set,
    and the `+` at the end of the strip, show a table of 128 screen codes (16 x 8, 2x size, page
    switch `$00–$7F` / `$80–$FF`) drawn from ROM set 1 (upper case and graphics) or ROM set 2
    (lower and upper case), read once from the machine with `readVic($1000, 4 KB)`. A click adds
    the character with its ROM shape (Undo removes it); one already in the set is marked and a
    click selects it. "In the C64" offers "Edit a copy" of any character of the live set.
  - **Draw** (fits 496 x 280): an 8 x 8 grid of 20 px cells (4 x 8 of 40 px in multicolour),
    Clear / Invert / shifts under it; on the right the strip (16 px pictures with the screen code
    in hex), Hires/Multicolour per character, Undo, Remove $NN, the pens, Copy bytes / Insert at
    cursor. Pens: hires `1 colour RAM`, `0 $D021 background`; multicolour `01 $D022 background 1`,
    `10 $D023 background 2`, `11 colour RAM (bits 0-2)`, `00 $D021 background` (the colour RAM
    preview offers 0-7 there). Several sets per learner (select, name, new, delete).
  - **Output:** a header comment (count; character n goes at the set's address + n * 8, the
    address a multiple of $800), then per character by screen code: `; screen code $40 (64),
    hires: 1 = colour RAM, 0 = $D021` (or the multicolour pairs), a label `<name>_40:` and 8
    `.byte` lines in %binary (or $hex in the Bytes view).
  - **Paste back:** through our assembler. Blocks after a `; screen code $NN` comment (its
    "multicolour" sets the mode) or after a label ending in `_NN` go to that code; plain bytes (a
    multiple of 8) go to the selected code and the ones after it. Errors say the learner's line,
    or which code has how many bytes.
  - **Live view ("In the C64"):** watches $D000-$D02E and $DD00-$DD02 only while open, reads the
    2 KB the VIC-II uses with `readVic` after each status (one call at a time), shows the address
    ("Characters at $3000", "(character ROM)" with the set's name), $D018, the bank, $D016 bit 4,
    swatches of $D021-$D023, and 128 characters per page with their screen codes; a click shows
    the character big with its address. Draw and Bytes watch nothing and call nothing; the ROM is
    read once per page load, when the picker first opens. Closing the tab drops every range.
  - **Saved with progress:** `Progress.charsets?: CharsetDrawing[]` (a separate block at the end
    of `src/course/progress.ts`; at most 16 sets; chars unique by code, 16 hex digits each, 4
    preview colours). `docs/progress-format.md` and `docs/architecture.md` are updated.
  - **References:** Programmer's Reference Guide ch. 3 ("Programmable characters") and app. B;
    Bauer, VIC-II article, 2.4.2, 3.2, 3.7.3.1 and 3.7.3.2 (multicolour text: 00 $D021, 01 $D022,
    10 $D023, 11 colour RAM bits 0-2 when colour RAM bit 3 is set). Each checked in the emulator
    (`charset/model.test.ts`, 25 tests):
    - Generated source for a set ($40 hires, $41 multicolour, $FF) assembled with our assembler
      at $3200 and shown with `$D018 = $1C`: the frame's 8 x 8 cells equal the drawn pixels, in
      hires, and in multicolour text mode with colour RAM 13 (multicolour, 11 = colour 5) beside
      colour RAM 3 (the same character in hires): the per-cell bit 3 switch.
    - `$D018` bits 1-3 to the address: $0800, $2000, $2800, $3000, $3800 in bank 0, $4000 and
      $5000 in bank 1 (RAM there, not the ROM): a mark at address + code * 8 shows in the frame.
    - The ROM: `$D018 = $14` (bank 0, $1000) and bank 2 ($9000) show the ROM's first 2 KB,
      `$16` ($1800) its second (screen code 1: "A" vs "a" from the ROM file the test loads);
      `readVic` returns the same bytes, and RAM (not I/O) at $D000.
    - The same source assembles with the real 64tass to the same bytes; it reads back unchanged.
  - **Tests:** `charset/model.test.ts` (25), `charset/CharsetTool.test.tsx` (11, jsdom with a
    fake client), `src/course/progress-charsets.test.ts` (3). `ToolTabs.test.tsx` and
    `scripts/smoke-tools.mjs` expect the Characters tab.
  - **Browser:** `scripts/smoke-charset.mjs`, one import and one call in `smoke-browser.mjs`. At
    1440 and 1280 x 900 every view (picking, Draw hires and multicolour, Bytes, In the C64) fits
    the open tool with nothing to scroll, as it is (341 px) and squeezed to 280 px. At 1440: after
    start-up the live view says "Characters at $1000 (character ROM)"; draw a brick on screen code
    $40, insert it at the cursor into lesson 2.4's editor after a program that sets `$D018 =
    $1C` and fills 12 cells with $40, Assemble & run: the live view follows to $3000, screen code
    $40 is the drawn brick at $3200 (and the C64 screen shows the row of bricks, see
    `T-075-live.png`); the set survives a reload. Screenshots: `docs/progress/T-075-add.png`,
    `-draw.png`, `-multicolour.png`, `-live-rom.png`, `-live.png` (from the smoke check with a
    screenshot directory).
  - **Open:**
    - The live view colours characters with $D021-$D023 from the machine and the set's preview
      colour RAM colour (colour RAM is per cell, not per character); it shows multicolour when
      $D016 bit 4 is set.
    - No "whole 2 KB set" output: the tool gives the edited characters; copying the ROM set to
      RAM is left to the program (T-086 decides how the lessons do it).
    - The sprite editor's live view still shows the CPU's view in the ROM area (T-121, which can
      now use `readVic`).
- 2026-12-12, final run (one complete run, on this branch with the local 64tass and ROMs):
  - `npm test`: 67 files, 1433 tests passed, none skipped.
  - `npm run lint`, `npm run typecheck` and `npm run format:check` pass.
  - `npm run test:browser` (which runs `npm run build`) passes: 412 checks ok, 0 failed, the
    character-set editor's 25 and the sprite editor's included.
  - `node scripts/walk-lessons.mjs`: 24 lessons, 0 notes.
  - New tickets: none.

### 2026-12-12 orchestrator

Merged to main; conflicts with the raster view (tab lists, `docs/architecture.md`) resolved as
unions. On main: 1530 tests pass with none skipped, lint, typecheck, format check and build pass,
`npm run test:browser` passes and the lesson walk completes all 28 lessons with 0 notes. Done.
