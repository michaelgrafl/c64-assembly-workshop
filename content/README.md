# Content

The lessons: one directory per lesson, `module-<m>/<m>.<n>-<slug>/`, with `lesson.md` (front matter
with checks, hints, predictions and questions, then the lesson text) and the lesson's `.asm`
programs. The format is documented in `docs/lesson-format.md`.

`npm test` runs every reference solution in the emulator against its own checks, checks that every
Modify and Make starter fails, and measures every prediction's answer on the machine (ADR-0003).
`src/course/facts-modules-0-2.test.ts`, `src/course/facts-module-3.test.ts` and
`src/course/facts-module-4.test.ts` check the C64 facts
the lesson text states (screen-code glyphs, the colours after boot, flag behaviour, decimal mode)
against the emulator and its ROMs.

## Outline: modules 0 to 4

Each lesson may use only what it or an earlier lesson introduces. "New" lists what a lesson
introduces; everything else it uses comes from an earlier row.

| Lesson | Title                           | New                                                                                                                                                                                     | Exercises                                                |
| ------ | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 0.1    | Counting in hex and binary      | bit, byte, binary `%`, hex `$`, nibble, 0-255, 16-bit addresses                                                                                                                         | quiz only (no program)                                   |
| 0.2    | Memory and registers            | memory map, address, register A/X/Y, PC, `lda #` `ldx #` `ldy #`, `rts`, `* = $0810`, a program is bytes                                                                                | Run, Modify, Make                                        |
| 0.3    | Your first store: the border    | `sta` absolute, `$D020` / `$D021`, the 16 colours, I/O registers keep 4 bits                                                                                                            | Run, Modify, Make: **project**, border and background    |
| 1.1    | Store and copy                  | `stx` `sty`, `tax` `tay` `txa` `tya` (a copy, source unchanged), free RAM at `$C000`                                                                                                    | Run, Modify, Make                                        |
| 1.2    | With or without `#`             | addressing modes: immediate, absolute, zero page; `lda $c000`; zero page `$FB`; instruction sizes                                                                                       | Run, Modify, Make: debugging (`lda $02`)                 |
| 1.3    | Screen memory                   | screen RAM `$0400`, row × 40 + column, screen codes vs. letters, `.enc "screen"`, `'h'`                                                                                                 | Run, Modify, Make                                        |
| 1.4    | Colour RAM: your name in colour | colour RAM `$D800`, light blue after boot                                                                                                                                               | Run, Modify, Make: **project**, your name on the screen  |
| 2.1    | Flags and branches              | flags N and Z, which instructions set them, `inx` `dex` `iny` `dey` `inc` `dec`, labels, `bne` `beq`, a loop                                                                            | Run, Modify, Make                                        |
| 2.2    | Compare and count up            | `cmp` `cpx` `cpy`, flag C after a compare, `bcc` `bcs`, counting up                                                                                                                     | Run, Modify, Make: debugging (off by one)                |
| 2.3    | Indexing with X                 | `sta $0400,x`, filling a row                                                                                                                                                            | Run, Modify, Make                                        |
| 2.4    | Counting down                   | counting down to 0 without `cpx`, the `$03ff,x` base, off-by-one                                                                                                                        | Run, Modify, Make: debugging (off by one)                |
| 2.5    | Text from a table               | `.text` data and labels on data, `lda msg,y`, a loop that stops at a 0 byte                                                                                                             | Run, Modify, Make                                        |
| 2.6    | Colour bars                     | reverse characters (`$A0`, a solid block), one loop filling five bands of 200 cells                                                                                                     | Run, Modify, Make: **project**, colour bars              |
| 3.1    | Adding with carry               | `clc` `adc`, flag C as the carry out of bit 7, results wrap past 255                                                                                                                    | Run, Modify, Make: debugging (forgotten `clc`)           |
| 3.2    | Subtracting with borrow         | `sec` `sbc`, C clear means a borrow, why a compare sets C, dividing by subtracting                                                                                                      | Run, Modify, Make                                        |
| 3.3    | Numbers bigger than 255         | 16-bit numbers in two bytes, low byte first; add and subtract the low byte first, the carry links them                                                                                  | Run, Modify, Make                                        |
| 3.4    | Masks                           | `and` `ora` `eor`: keep, set and flip bits; masks such as `#$0f` and `#$80`                                                                                                             | Run, Modify, Make                                        |
| 3.5    | Shifts                          | `asl` `lsr` `rol` `ror`, the bit that falls out goes into C; × 2, × 8, × 40 = × 32 + × 8                                                                                                | Run, Modify, Make                                        |
| 3.6    | Decimal mode: a score           | `sed` `cld`, BCD (one digit per nibble), Z after a decimal add on the 6502, printing a BCD byte as two digits, `lda $fa,x` (zero page with X)                                           | Run, Modify, Make: **project**, a 6-digit score          |
| 4.1    | Subroutines                     | `jsr`, `rts` returns to the line after the `jsr`, values passed in registers, a header saying what goes in and what changes, subroutines after the main `rts`, **Over** in the debugger | Run, Modify, Make                                        |
| 4.2    | The stack                       | the stack page `$0100`–`$01FF`, SP, a push goes down; what `jsr` pushes (the address of its last byte, high byte first); `pha` `pla` `php` `plp`; the Stack tab                         | Run, Modify, Make: debugging (a `pha` without its `pla`) |
| 4.3    | Pointers                        | `sta ($fb),y`: a pointer in two zero-page cells, low byte first; Y is added with the carry; moving a pointer down a row with a 16-bit add                                               | Run, Modify, Make                                        |
| 4.4    | Tables of addresses             | `<` and `>` (low and high byte), two tables `rowlo` and `rowhi` of the 25 row addresses, `lda rowlo,x`; colour RAM is `$D400` above the screen                                          | Run, Modify, Make                                        |
| 4.5    | `plot` and a playfield          | the `plot` subroutine (below), keeping registers with `sty`/`ldy` and the stack, `clear`, drawing a frame with two loops                                                                | Run, Modify, Make: **project**, a playfield border       |

Every lesson has a review bank (`review:` in the front matter) of questions on its opcodes, flags
and addresses, for the review queue (T-009). The instructions and memory landmarks in "New" are
also listed in each lesson's `introduces:` front matter, for the course map; `npm test` checks them
against the lessons' programs and text (`docs/lesson-format.md`, "What a lesson introduces"). The
module list and landmarks of the whole course are in `src/course/modules.ts`.

## Shared routines: `plot`, `clear` and the row tables (module 4)

Lesson 4.5 fixes these routines; modules 5 to 8, Pong and Breakout reuse them as they are. Copy
them from `content/module-4/4.5-plot-and-a-playfield/playfield-solution.asm` (everything from
`; clear:` on). Until multi-file projects exist (T-071), a lesson that uses them carries a copy at
the end of its program, after the main program's `rts`. Checked in
`src/course/facts-module-4.test.ts` ("plot and clear").

**`plot`**: put a character on the screen, in a colour.

|                |                                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| In             | A = screen code, X = column (0–39), Y = row (0–24), `$02` = colour (0–15)                                                                     |
| Out            | A, X and Y as they were                                                                                                                       |
| Changes        | `$FB`/`$FC` (left pointing into colour RAM: the cell's row + `$D400`), `$FD` (the row), the flags; 1 byte of stack besides the return address |
| Does not check | X and Y are not range-checked: a row above 24 reads past the tables                                                                           |

**`clear`**: fills screen RAM `$0400`–`$07E7` with spaces (`$20`); colour RAM is left alone.
Changes A, X and the flags.

**`rowlo` / `rowhi`**: two 25-byte tables, the low and high bytes of the address of each screen
row, `$0400` + row × 40, written as `.byte <$0400, <$0428, …` and `.byte >$0400, …`. The colour RAM
row is the same address + `$D400` (high byte + `$D4`).

Zero page: `plot` uses `$02` and `$FB`–`$FD`; `$FE` is the only free zero-page byte left
(C64-Wiki, Zeropage, lists `$02` and `$FB`–`$FE` as unused). Keep game variables, such as a
paddle's column, in `$FE` or in labelled bytes of the program (`.byte`), not in `$FB`–`$FD`.

## Using the debugger in lesson text

A lesson program returns to BASIC within a frame, so "press Assemble & run, then Step" steps
through BASIC in the ROM, and after a plain run the register boxes show BASIC's values. Lessons use
these sequences, checked in the browser (T-030, T-031, T-041, T-040):

- "Press **❚▶ Step** at the top of the editor (Assemble & step)": the program starts paused before
  its first instruction. **To rts** under the C64 screen then runs it to just before its last
  `rts` (the one that returns to BASIC).
- "Put a breakpoint on `<instruction>` (line n) and press **Assemble & run**": the C64 stops before
  that line. Name the instruction, not only the line number; a breakpoint on a comment, blank or
  `* =` line never stops.
- Then **Step** (one instruction, with a note on what changed), **◀ Back**, or ▶ (runs on to the
  next stop: once per pass in a loop, or to the end).
- Inside a subroutine (after **Step** on a `jsr`): "press **Out** to finish `plot` and stop on the
  line after the `jsr`" (T-109). Name it **Out**, and say where it stops. **Over** pressed _on_ a
  `jsr` runs the whole call; **Out** is for when the learner is already inside. **To rts** is not
  the same: it runs to the program's last `rts`, not the subroutine's.
- To stop on one pass of a loop (T-040): "type `x = $27` into **Stop at breakpoints only when**,
  under the C64's buttons, and press **Assemble & run**". A register (A, X or Y), a comparison
  (`=`, `<>`, `<`, `>`, `<=`, `>=`) and a number; it applies to every breakpoint, and an empty field
  stops every time. It is emptied when the learner moves to another exercise.
- To read what a program leaves in A, X, Y and the flags, a breakpoint on `rts`.
- To see memory the program stored to, the memory view while paused: stored bytes are highlighted.
  For another address: "type `$FB` into the address field above the memory view" (3.3).

The **Raster** tab under the C64 screen (T-076, docs/raster.md) shows the last frame: "open the
**Raster** tab: the frame budget says how many of the frame's 19 656 cycles your code used". A
wait loop that only reads (`lda $d012` / `cmp` / `bne`) shows as _waiting_, not as your code; the
list says how often each label ran in the frame ("work 1×"). Name the tab **Raster**; quote the
budget as "your code uses … of 19 656 cycles".

Lesson 0.2 (Run) introduces Assemble & step and To rts, 1.1 (Run) teaches Step and breakpoints;
later lessons refer to them briefly. Don't rely on the C64 picture while paused (it can be half drawn, T-022) or on
the exact wording of check messages.
