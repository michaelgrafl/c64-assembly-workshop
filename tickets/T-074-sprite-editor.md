---
id: T-074
title: Sprite editor
status: done
depends: [T-079]
decisions: []
---

## Goal

The learner draws a sprite and gets the bytes for their program, and can see the sprites the running program has.

## Scope

- A 24 x 21 grid, hires and multicolour (double-wide pixels, the three colour sources named as
  the VIC-II names them), draw / erase / clear / invert / shift by a pixel.
- Output as 63 `.byte` values (plus the 64th padding byte) in 64tass syntax, copy to clipboard
  and insert at the cursor; paste bytes back in to edit an existing sprite.
- Live view: for each of the 8 sprites, on/off, position (with the 9th X bit), colour, pointer
  and picture, read from the machine (`$D000`-`$D02E`, the pointers at the end of screen RAM).
- The learner's drawings are saved with progress.

## Acceptance

- Tests: grid to bytes and back for hires and multicolour, against a sprite displayed in the
  emulator (the frame shows the drawn pixels).
- The live view matches the machine in a browser test with a program that shows a sprite.

## Log

- 2026-12-12: Implemented. Results of the final run are in the entry below.
  - **Where:** `src/ui/tools/sprites/`. `model.ts` is pure: the pixels, the edits, the 64tass
    source, reading pasted bytes, and the 8 sprites from the registers. `SpriteTool.tsx` is the
    component. `TOOLS` has one new line: `{ id: 'sprites', title: 'Sprites' }`.
  - **Layout** (496 x 280-341 px): three views, switched by a segmented control inside the panel.
    I first put the switch in `ToolBar`, but then the five tabs wrapped to a second row whenever
    Sprites was open, so I moved it into the panel.
    - **Draw:** a 24 x 21 grid of 9 px cells. In multicolour it is 12 x 21 cells, 18 px wide. Under
      the grid: Clear, Invert, and shift left/right/up/down by one pixel. In multicolour a pixel is
      two bits, and a shift wraps round, so the opposite shift undoes it. On the right: Hires or
      Multicolour, Undo (50 steps; it also undoes Delete), the pens, and Copy bytes / Insert at
      cursor.
      - The pens name the colour source and its bits: `01 $D025 multicolour 0`, `10 sprite colour
        $D027+n`, `11 $D026 multicolour 1`, `00 transparent`. In hires: `1 sprite colour $D027+n`
        and `0 transparent`.
      - Each pen has a preview colour select. These colours are for the preview only; the program
        sets the real ones.
      - Drawing: a click paints with the pen. A click on a pixel that already has the pen's
        colour clears it, a drag paints the whole stroke, and the right button erases.
      - Keyboard: the arrow keys move a cursor and Space paints.
    - **Bytes:** a textarea with the generated source, in %binary (each row shows the picture) or
      $hex. Copy and Insert at cursor are here too. When the learner pastes or types over the
      text, the buttons change to "Use these bytes" and "Back to the drawing's bytes".
    - **In the C64:** the screen and pointer addresses, $D025 / $D026 / $D021 swatches, and 8 cards
      in a 4 x 2 grid. Each card shows on/off, colour, hires/multi, ×2 W/H when expanded,
      X (with the 9th bit) and Y, pointer → data address, and the picture (SVG, in the machine's
      colours). A click on the picture copies it into a new drawing ("Edit a copy").
    - The head row of Draw and Bytes also has the drawing picker: select, name, new, delete.
  - **Output:** a comment, a label made from the drawing's name, 21 `.byte` lines of 3 bytes, and
    `.byte 0` as the 64th, padding byte. The comment says the address must be a multiple of 64. The
    label is a valid 64tass identifier: names that are a register or a mnemonic (`x`, `lda`) get
    `_sprite` appended, and a name that starts with a digit gets `sprite_` in front.
  - **Reading bytes back:** the pasted text goes through our own assembler, so `.byte` lines with
    labels, comments and any number format work. Plain number lists are wrapped in `.byte`. The
    text must hold 63 or 64 bytes. Other text gets a message: an assembler error with its line,
    or how many bytes it holds.
  - **Saved with progress:** a new optional field `Progress.sprites: SpriteDrawing[]` (`name`,
    `multicolour`, `bytes` as 126 hex digits, 4 preview colours, at most 64 drawings). It is a
    separate block at the end of `src/course/progress.ts`, with two lines in the `Progress`
    interface and `parseProgress`. Export and import carry it. `docs/progress-format.md` is
    updated. The state of the tool itself (view, pen, cursor, undo) is in `useToolState`.
  - **Insert at the cursor:** `src/ui/editor/insert.ts` has `registerInserter` and
    `insertAtCursor(text)`, which returns `'inserted' | 'read-only' | 'no-editor'`. `CodeEditor`
    registers `insertLines`, which inserts whole lines and never splits one: at a line start the
    text goes before that line, otherwise after it. It then selects the text and focuses the
    editor. A read-only library file (T-071) is refused, and the tool says why.
  - **Live data:** the Draw and Bytes views watch no memory. "In the C64" uses one `useWatch`
    that grows in steps: first $D000-$D02E and $DD00-$DD02, then the 8 pointers at screen +
    $3F8, then 64 bytes at each data address. It is memoised on a string of the addresses.
    - The video memory comes from `$DD00`/`$DD02` (bank = 3 − port A bits 0-1; a bit set as an
      input reads 1) and `$D018` bits 4-7.
    - Where the VIC-II would read the character ROM ($1000-$1FFF in banks 0 and 2), the card
      says "ROM" and its picture shows the CPU's view. T-121 is the follow-up.
    - Closing the tab drops every range (test).
  - **Colours:** `C64_COLOURS` is the emulator's palette as CSS. A test compares it with
    `palette()`; my first values from memory were wrong.
  - **References:** C64 Programmer's Reference Guide, chapter 3, "Sprites"; Bauer, "The MOS
    6567/6569 video controller (VIC-II)", 3.8 and 3.8.1 for the multicolour bit pairs
    (01 = $D025, 10 = $D027+n, 11 = $D026, 00 transparent), and 2.4.2 and 3.2 for the bank and
    $D018. I checked each of these in the emulator (`model.test.ts`):
    - A hires and a multicolour test picture (all three pairs, asymmetric) are assembled from the
      generated source and shown as sprite 0. The 24 x 21 area of `framebufferIndexed()` equals
      the drawn pixels in the expected colours, double wide in multicolour.
    - Default screen: the pointers are at $07F8, the data address is pointer x 64 ($81 →
      $2040), the 9th bit of X comes from $D010, and expand Y is $D017.
    - VIC bank 1 via $DD00 with the screen at $4400 via $D018: the pointers are at $47F8, and the
      sprite from $4800 shows in the frame.
    - The generated source also assembles with the real 64tass (`.toolchain/64tass`) to the same
      bytes.
  - **Tests:** `model.test.ts` (20), `SpriteTool.test.tsx` (12, jsdom: drawing, multicolour pens
    and bit pairs, drag, edits and undo, keyboard, several drawings, insert, read-only, paste
    back, hex, the live view's ranges in their order and the cards, edit a copy, ranges dropped
    on close), `src/ui/editor/insert.test.ts` (5), `src/course/progress-sprites.test.ts` (3).
    `ToolTabs.test.tsx` and `scripts/smoke-tools.mjs` now expect the Sprites tab.
  - **Browser:** `scripts/smoke-sprites.mjs`, with one import and one call in `smoke-browser.mjs`.
    - At 1440 and 1280 x 900, each of the three views fits the open tool with nothing to scroll,
      both as it is (341 px) and squeezed to the 280 px T-095 guarantees.
    - At 1440: draw a ball by clicking, then put a program into lesson 2.4's editor that turns on
      sprite 0 at X 300 (9th bit), Y 120, colour 7, with the data at $2000. Insert the sprite at
      the cursor and Assemble & run. The live view shows sprite 0 on at X 300 · Y 120, $80 →
      $2000, hires, $D027 = 7, the other 7 sprites off, and the same picture as the grid.
    - The drawing survives a reload.
    - Multicolour: the pens are named as above, three bands are drawn with the three sources, and
      the live picture shows 01/10/11 in $D025/$D027/$D026.
    - Screenshots at 1440 x 900: `docs/progress/T-074-draw.png`, `T-074-multicolour.png`,
      `T-074-live.png`, `T-074-live-multicolour.png` (run with `--tools-screenshots`).
  - **Open:**
    - The live pictures are the CPU's view of memory (T-121).
    - The live card shows the picture unexpanded.
    - Drag painting uses `elementFromPoint`, which on touch screens works only on browsers that
      fire pointermove during a touch.
    - Clipboard copy needs the browser's permission. When it is refused, the message points to
      the Bytes view's text.
- 2026-12-12, final run (one complete run, on this branch with the local 64tass and ROMs):
  - `npm test`: 60 files, 1275 tests passed, none skipped.
  - `npm run lint`, `npm run typecheck` and `npm run format:check` pass.
  - `npm run test:browser` (which runs `npm run build`) passes: 345 checks ok, 0 failed, the
    sprite editor's included.
  - `node scripts/walk-lessons.mjs`: 19 lessons, 0 notes.
  - New ticket: T-121 (read memory as the VIC-II sees it, for the live view).

### 2026-12-12 orchestrator

Merged to main (conflicts with tickets built in parallel resolved as unions; see the merge commit).
On main: 1394 tests pass with none skipped, lint, typecheck, format check and build pass,
`npm run test:browser` passes and the lesson walk completes all 24 lessons with 0 notes. Done.
