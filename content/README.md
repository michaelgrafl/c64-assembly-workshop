# Content

The lessons: one directory per lesson, `module-<m>/<m>.<n>-<slug>/`, with `lesson.md` (front matter
with checks, hints, predictions and questions, then the lesson text) and the lesson's `.asm`
programs. The format is documented in `docs/lesson-format.md`.

`npm test` runs every reference solution in the emulator against its own checks, checks that every
Modify and Make starter fails, and measures every prediction's answer on the machine (ADR-0003).
`src/course/facts-modules-0-2.test.ts` and `src/course/facts-module-3.test.ts` to
`src/course/facts-module-10.test.ts` check the C64 facts
the lesson text states (screen-code glyphs, the colours after boot, flag behaviour, decimal mode)
against the emulator and its ROMs.

## Outline: modules 0 to 10

Each lesson may use only what it or an earlier lesson introduces. "New" lists what a lesson
introduces; everything else it uses comes from an earlier row.

| Lesson | Title                           | New                                                                                                                                                                                                                                                                                                                                                       | Exercises                                                |
| ------ | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 0.1    | Counting in hex and binary      | bit, byte, binary `%`, hex `$`, nibble, 0-255, 16-bit addresses                                                                                                                                                                                                                                                                                           | quiz only (no program)                                   |
| 0.2    | Memory and registers            | memory map, address, register A/X/Y, PC, `lda #` `ldx #` `ldy #`, `rts`, `* = $0810`, a program is bytes                                                                                                                                                                                                                                                  | Run, Modify, Make                                        |
| 0.3    | Your first store: the border    | `sta` absolute, `$D020` / `$D021`, the 16 colours, I/O registers keep 4 bits                                                                                                                                                                                                                                                                              | Run, Modify, Make: **project**, border and background    |
| 1.1    | Store and copy                  | `stx` `sty`, `tax` `tay` `txa` `tya` (a copy, source unchanged), free RAM at `$C000`                                                                                                                                                                                                                                                                      | Run, Modify, Make                                        |
| 1.2    | With or without `#`             | addressing modes: immediate, absolute, zero page; `lda $c000`; zero page `$FB`; instruction sizes                                                                                                                                                                                                                                                         | Run, Modify, Make: debugging (`lda $02`)                 |
| 1.3    | Screen memory                   | screen RAM `$0400`, row × 40 + column, screen codes vs. letters, `.enc "screen"`, `'h'`                                                                                                                                                                                                                                                                   | Run, Modify, Make                                        |
| 1.4    | Colour RAM: your name in colour | colour RAM `$D800`, light blue after boot                                                                                                                                                                                                                                                                                                                 | Run, Modify, Make: **project**, your name on the screen  |
| 2.1    | Flags and branches              | flags N and Z, which instructions set them, `inx` `dex` `iny` `dey` `inc` `dec`, labels, `bne` `beq`, a loop                                                                                                                                                                                                                                              | Run, Modify, Make                                        |
| 2.2    | Compare and count up            | `cmp` `cpx` `cpy`, flag C after a compare, `bcc` `bcs`, counting up                                                                                                                                                                                                                                                                                       | Run, Modify, Make: debugging (off by one)                |
| 2.3    | Indexing with X                 | `sta $0400,x`, filling a row                                                                                                                                                                                                                                                                                                                              | Run, Modify, Make                                        |
| 2.4    | Counting down                   | counting down to 0 without `cpx`, the `$03ff,x` base, off-by-one                                                                                                                                                                                                                                                                                          | Run, Modify, Make: debugging (off by one)                |
| 2.5    | Text from a table               | `.text` data and labels on data, `lda msg,y`, a loop that stops at a 0 byte                                                                                                                                                                                                                                                                               | Run, Modify, Make                                        |
| 2.6    | Colour bars                     | reverse characters (`$A0`, a solid block), one loop filling five bands of 200 cells                                                                                                                                                                                                                                                                       | Run, Modify, Make: **project**, colour bars              |
| 3.1    | Adding with carry               | `clc` `adc`, flag C as the carry out of bit 7, results wrap past 255                                                                                                                                                                                                                                                                                      | Run, Modify, Make: debugging (forgotten `clc`)           |
| 3.2    | Subtracting with borrow         | `sec` `sbc`, C clear means a borrow, why a compare sets C, dividing by subtracting                                                                                                                                                                                                                                                                        | Run, Modify, Make                                        |
| 3.3    | Numbers bigger than 255         | 16-bit numbers in two bytes, low byte first; add and subtract the low byte first, the carry links them                                                                                                                                                                                                                                                    | Run, Modify, Make                                        |
| 3.4    | Masks                           | `and` `ora` `eor`: keep, set and flip bits; masks such as `#$0f` and `#$80`                                                                                                                                                                                                                                                                               | Run, Modify, Make                                        |
| 3.5    | Shifts                          | `asl` `lsr` `rol` `ror`, the bit that falls out goes into C; × 2, × 8, × 40 = × 32 + × 8                                                                                                                                                                                                                                                                  | Run, Modify, Make                                        |
| 3.6    | Decimal mode: a score           | `sed` `cld`, BCD (one digit per nibble), Z after a decimal add on the 6502, printing a BCD byte as two digits, `lda $fa,x` (zero page with X)                                                                                                                                                                                                             | Run, Modify, Make: **project**, a 6-digit score          |
| 4.1    | Subroutines                     | `jsr`, `rts` returns to the line after the `jsr`, values passed in registers, a header saying what goes in and what changes, subroutines after the main `rts`, **Over** in the debugger                                                                                                                                                                   | Run, Modify, Make                                        |
| 4.2    | The stack                       | the stack page `$0100`–`$01FF`, SP, a push goes down; what `jsr` pushes (the address of its last byte, high byte first); `pha` `pla` `php` `plp`; the Stack tab                                                                                                                                                                                           | Run, Modify, Make: debugging (a `pha` without its `pla`) |
| 4.3    | Pointers                        | `sta ($fb),y`: a pointer in two zero-page cells, low byte first; Y is added with the carry; moving a pointer down a row with a 16-bit add                                                                                                                                                                                                                 | Run, Modify, Make                                        |
| 4.4    | Tables of addresses             | `<` and `>` (low and high byte), two tables `rowlo` and `rowhi` of the 25 row addresses, `lda rowlo,x`; colour RAM is `$D400` above the screen                                                                                                                                                                                                            | Run, Modify, Make                                        |
| 4.5    | `plot` and a playfield          | the `plot` subroutine (below), keeping registers with `sty`/`ldy` and the stack, `clear`, drawing a frame with two loops                                                                                                                                                                                                                                  | Run, Modify, Make: **project**, a playfield border       |
| 5.1    | The frame loop                  | a program that never returns, `jmp`; the raster beam, `$D012`, 312 lines, 50 frames a second, `$D011` bit 7; `wait` for line 250; `sei`; a named byte `col = $c000`; `.include "plot.asm"`                                                                                                                                                                | Run, Modify, Make                                        |
| 5.2    | The joystick                    | joystick 2 in `$DC00`, bits 0–4 up down left right fire, 0 while held; one bit at a time with `and`; held means every frame; the arrow keys in the app                                                                                                                                                                                                    | Run, Modify, Make                                        |
| 5.3    | The keyboard                    | the key matrix: select a line in `$DC00`, read `$DC01`, 0 while held; a table of six keys; why not `GETIN`                                                                                                                                                                                                                                                | Run, Modify, Make                                        |
| 5.4    | A paddle                        | `field` in `field.asm`; a paddle of five characters on row 23; where it may go (columns 1 to 34); rub out, move, draw                                                                                                                                                                                                                                     | Run, Modify, Make: **project**, a paddle at 50 Hz        |
| 6.1    | A sprite                        | a sprite: 24 × 21 pixels over the characters, 63 bytes, 3 per row; the pointer (`$07F8` + n, address ÷ 64), data at a multiple of 64 (`* = $2000`, not `$1000`–`$1FFF`); `$D015` one bit per sprite, `$D027` colour, `$D000`/`$D001` X and Y; the sprite stays after `rts`; the Sprites tab (Draw, Insert at cursor, In the C64)                          | Run, Modify (draw the ball), Make                        |
| 6.2    | The 9th bit of X                | X = 24 + 8 × column, Y = 50 + 8 × row; the border hides sprites (whole sprite X 24–320, Y 50–229; the ball X 24–336, Y 50–242); bit 8 of X in `$D010`; X in two bytes `ballx`/`ballxh`                                                                                                                                                                    | Run, Modify, Make                                        |
| 6.3    | Velocity                        | velocity `dx`/`dy` added each frame; two's complement (−1 = `$FF`, −n = 256 − n, bit 7 the sign, N copies it); −2 in two bytes is `$FFFE`; turning round is 0 − v                                                                                                                                                                                         | Run, Modify, Make                                        |
| 6.4    | A bouncing ball                 | the ball inside `field` (X 32–328, Y 58–234); a 9-bit X compared with the walls; 0 − `dx` in two bytes; subroutines `showball`, `moveball`, `bouncex`; moving the sprite right after line 250                                                                                                                                                             | Run, Modify, Make: **project**, a ball that bounces      |
| 6.5    | Pong (the milestone: a project) | nothing new: three sprites at once, `showball` keeping the other bits of `$D010`, a paddle hit as one subtraction (`bally` + 7 − `pady`, 0–27), `dy` from a table by the quarter hit, score digits with `plot`, a serve counter, an `over` flag                                                                                                           | Project: 7 milestones (ADR-0021)                         |
| 7.1    | Interrupts                      | an interrupt: the CPU pushes the return address and the flags, sets I, goes through `$FFFE` to `$FF48`; the KERNAL pushes A, X, Y and does `jmp ($0314)`; the vector `$0314`/`$0315` (normally `$EA31`); hooking it between `sei` and `cli`; `#<label`, `#>label`; the handler ends with `jmp $ea31`; it outlives the program                             | Run, Modify, Make                                        |
| 7.2    | The raster interrupt            | `$D012` written: the line to interrupt at, bit 8 in `$D011` bit 7; `$D01A` bit 0 allows it; `$D019` bit 0 written: "seen" (also once in the setup); `$7F` to `$DC0D` and a read switch the timer off; `jmp $ea81` (`pla tay pla tax pla rti`) or `$EA31` once per frame; a raster split; telling two interrupts apart by reading `$D012`, or with a table | Run, Modify, Make                                        |
| 7.3    | A panel and a playfield         | rows and raster lines (row r is lines 51 + 8r to 58 + 8r); a split hidden behind a wall row; a colour stored below the screen counts for the next frame; the frame's work in the interrupt (`tick`), once per frame; the main program left in `stay: jmp stay`; what a handler shares with the main program; D and interrupts                             | Run, Modify, Make: **project**, the panel counts bounces |
| 8.1    | Which cell?                     | from sprite coordinates to a cell: column = (X + 4 − 24) ÷ 8, row = (Y + 4 − 50) ÷ 8, the middle of the ball; a 9-bit number divided by 2 with `lsr` and `ror`; `cell`, `col`/`row`                                                                                                                                                                       | Run, Modify, Make: debugging (the forgotten 9th bit)     |
| 8.2    | Hitting a brick                 | reading the screen: `lda ($fb),y`, `look`; a hit is "the cell is not a space"; rub out and `jsr turny`; the screen is the map, the screen code says what was hit; `$D01F` (and `$D01E`) shown, and why the game does not use them                                                                                                                         | Run, Modify, Make                                        |
| 8.3    | A wall of bricks                | a level as a table `map`, one byte per brick (0 or the colour); bricks 4 cells wide at columns 4, 8 … 32, rows 5 to 9; `wall`, `brick`; the hit brick's first column with `and #%11111100`; `left` counts the bricks                                                                                                                                      | Run, Modify, Make                                        |
| 8.4    | Your own characters             | a character: 8 bytes; a set: 256 of them, screen code n at set + n × 8; `$D018` bits 1–3 × `$0800`; the character ROM behind the I/O chips, bit 2 of `$01`, `sei` round the copy; copying the set to `$3000` and replacing `$40`–`$42`; the Characters tab                                                                                                | Run, Modify, Make                                        |
| 8.5    | Game states                     | a state byte and one piece of code per state; `.word`, a table of addresses, `asl` for the offset, `jmp (jump)`; a state changes the state; things done once on the way in; `hitpad` (Y 218, look at row 22)                                                                                                                                              | Run, Modify, Make: **project**, the ball breaks bricks   |
| 9.1    | One voice                       | the SID at `$D400`–`$D418`, three voices of 7 registers; the frequency value (Hz × 17.03 on PAL), a note table; the control register `$D404`: waveform bits 4–7 and the gate; the pulse width; the volume in `$D418`; the registers cannot be read; the SID tab; the app's Sound switch                                                                   | Run, Modify, Make                                        |
| 9.2    | The envelope                    | attack, decay, sustain, release in `$D405` and `$D406`; times and the sustain level (S × 17); the envelope starts when the gate goes from 0 to 1, so the gate has to go off                                                                                                                                                                               | Run, Modify, Make: debugging (the gate left on)          |
| 9.3    | Sound effects                   | a driver: `sfx` starts, `sfxtick` once per frame ends; effects as tables (`efreq`, `ewave`, `etime`, `estep`); one voice, the newest sound wins; a slide with a copy of the frequency byte; subroutines that report in the carry flag                                                                                                                     | Run, Modify, Make: **project**, bounce and break sounds  |
| 10.1   | Breakout                        | nothing new: the capstone, a project of seven milestones without starter code (frame loop on a raster interrupt, paddle, ball, bricks, score and lives, sound, title and levels); the cell ahead of the ball                                                                                                                                              | **Project** (ADR-0021)                                   |

Every lesson has a review bank (`review:` in the front matter) of questions on its opcodes, flags
and addresses, for the review queue (T-009). The instructions and memory landmarks in "New" are
also listed in each lesson's `introduces:` front matter, for the course map; `npm test` checks them
against the lessons' programs and text (`docs/lesson-format.md`, "What a lesson introduces"). The
module list and landmarks of the whole course are in `src/course/modules.ts`.

## Shared routines: `plot`, `clear` and the row tables (module 4)

Lesson 4.5 fixes these routines; modules 5 to 8, Pong and Breakout reuse them as they are.

**From module 5 on they are a provided library file** (decided in T-082; ADR-0019): every lesson
directory that uses them holds a copy of `plot.asm` (two comment lines, then everything from
`; clear:` on in `content/module-4/4.5-plot-and-a-playfield/playfield-solution.asm`), lists it in
each exercise's `library`, and its programs end with `.include "plot.asm"`, after the main loop
and its subroutines. Lesson 5.1 introduces `.include` and the locked tab. `facts-module-5.test.ts`
checks that every module 5 copy equals the 4.5 routines; extend that test, or copy the file
unchanged, in later modules. Checked in `src/course/facts-module-4.test.ts` ("plot and clear").

**`field`** (`field.asm`, from lesson 5.4 on, a second library file): the 4.5 Make as a subroutine.
Clears the screen and draws the light grey frame of solid blocks (rows 0 and 24, columns 0 and
39). Changes A, X, Y, the flags, and leaves `$02` at 15. Include it after `plot.asm`. Its labels
`field`, `ftop` and `fside` are taken, as are `clear`, `cloop`, `plot`, `rowlo` and `rowhi`.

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
(C64-Wiki, Zeropage, lists `$02` and `$FB`–`$FE` as unused).

## Game variables (module 5 on)

Game variables live in the free RAM at `$C000` (lesson 1.1), each named with a constant at the top
of the program: `col = $c000`. Not in labelled `.byte`s inside the program: checks need a fixed
address (`change` and `memory` checks on the variable), and a `.byte` moves whenever the learner's
code above it changes. Lesson 5.1 teaches the named byte. Used so far, per exercise (the programs
are separate, so later lessons may reuse the addresses):

| Address | Name     | Meaning                                    | Lessons    |
| ------- | -------- | ------------------------------------------ | ---------- |
| `$C000` | `col`    | the ball's column (0–39)                   | 5.1–5.3    |
| `$C001` | `dir`    | 0 = moving right, 1 = moving left          | 5.1 Make   |
| `$C001` | `row`    | the ball's row (0–24)                      | 5.2 Modify |
| `$C000` | `paddle` | the column of the paddle's left end (1–34) | 5.4        |
| `$C010` | `ballx`  | the ball's X, its low 8 bits               | 6.2–6.4    |
| `$C011` | `ballxh` | the ball's X, bit 8 (0 or 1)               | 6.2–6.4    |
| `$C012` | `bally`  | the ball's Y                               | 6.3–6.4    |
| `$C013` | `dx`     | X velocity, pixels per frame: low byte     | 6.3–6.4    |
| `$C014` | `dxh`    | X velocity: high byte (`$00` or `$FF`)     | 6.3–6.4    |
| `$C015` | `dy`     | Y velocity, pixels per frame, signed       | 6.3–6.4    |

The paddle of the project (5.4): five solid blocks (`$A0`), white, on row 23 of the playfield, from
column `paddle` to `paddle` + 4, moved one column per frame by joystick 2.

## Sprites (module 6 on)

- **The ball** is sprite 0, white (`$D027` = 1), its picture an 8 × 8 ball in the top-left corner
  of the sprite (rows 0–7, bits 7–0 of the first byte of each row), the rest empty. Its data is at
  `$2000` (pointer `$80` in `$07F8`), written after the includes as `* = $2000` and 21 `.byte`
  lines plus the padding byte, in the Sprites tab's format (label `ball:`).
  `facts-module-6.test.ts` checks that every module 6 program has exactly these 64 bytes.
- **Why `$2000`:** the pointer is the address ÷ 64, so the data must start at a multiple of 64, and
  in `$1000`–`$1FFF` the VIC-II reads the character ROM, not RAM (checked). The program at `$0810`
  must stay below `$2000` (about 6 KB): a program that grows past it overlaps the picture (the
  assembler reports overlapping output). T-121: the Sprites tab's live view also marks
  `$1000`–`$1FFF` as ROM.
- **Coordinates against cells** (measured in `facts-module-6.test.ts`): the sprite's top-left pixel
  at X, Y covers the cell column (X − 24) ÷ 8, row (Y − 50) ÷ 8 when both divide evenly; X 24, Y 50
  is row 0, column 0. With the ball in the corner, the ball's 8 × 8 pixels are exactly that cell.
  The border hides sprites (it is drawn over them).
- **Inside `field`:** the ball is next to the left wall at X 32, the right wall at X 328 (256 + 72),
  the top wall at Y 58 and the bottom wall at Y 234; between these it touches no wall pixel.
- **When:** the frame loop writes the sprite's registers first thing after `wait` (lines 250–252,
  measured), below the playfield; a write while the beam draws the sprite shows it in two places
  for that frame (checked).
- **Checks:** `sprite` and `sprite-moves` (docs/lesson-format.md, "Sprite checks") read X with its
  9th bit. Use `sprite-moves` with `every` for "moves by dx, dy per frame", `sprite` with an `x`/`y`
  range and `every` for "stays inside", and `sprite` with `by` for "reaches the wall". Leave a
  frame of slack around each bounce (the frame of the turn moves by the old velocity).

- **In the browser:** `node scripts/try-module-6.mjs` (after `npm run build`) tries the Run steps
  of 6.1 to 6.4 in Chromium, and 6.1's Modify (draw the ball, Insert at cursor).

### Pong (lesson 6.5, T-084)

The milestone between modules 6 and 7 is a project (ADR-0021): `content/module-6/6.5-pong/`, on
the course map under "Milestone: Pong" (`lessons: ['6.5']` in `src/course/modules.ts`). The brief in
its `lesson.md` is the spec; `facts-pong.test.ts` measures what it states.

- **The game:** you (joystick 2, sprite 1, X 40) against the computer (sprite 2, X 320), paddles 4
  × 21 pixels moving in Y 58–218; the ball as in 6.4 but `dx` ±4. Serve: 40 frames in the middle
  (X 176, Y 138), then on with the `dx`, `dy` it had. First to 3 wins (the tests of the last
  milestone must fit 300 frames, ADR-0021: an idle player has lost by frame 229); fire restarts.
- **Variables:** `pady1` `$C000`, `pady2` `$C001`, the ball at `$C010`–`$C015` as in module 6,
  `score1` `$C020`, `score2` `$C021`, `serve` `$C022`, `over` `$C023`.
- **Files:** the learner's `main.asm`, `paddles.asm`, `score.asm`, `pictures.asm` (ball at `$2000`,
  paddle at `$2040`; included last); library `ball.asm` (`showball` that keeps the other sprites'
  bits of `$D010`, `moveball`, `bouncey`, `wait`), `plot.asm`, `field.asm`. Labels taken by the
  library: `showball`, `moveball`, `bouncey`, `turny`, `yok`, `wait`, `wait2`, and those of
  `plot.asm` and `field.asm`.
- **The reference directories** `court/` … `win/` were cut from one source by level; when a
  routine changes, change it in every later directory too (the harness runs each against every
  earlier milestone's tests, about 30 s in all).
- **The computer** moves 2 pixels per frame towards a band (`bally` between `pady2` + 2 and + 10),
  so it returns every ball with `dy` ±1 and loses steep ones (`dy` ±3 from a paddle's end
  quarters). Measured: middle hits rally for 4000 frames without a point; bottom-end hits win 3 : 0.
- **The walk** plays a whole match after the last milestone (`scripts/play-pong.mjs`). A paddle
  left standing can meet a gentle ball again and again (seen: a rally that did not end in 120 s),
  so the walk keeps the paddle away from the ball to lose.
- **For later modules:** module 7 can move the score out of the top wall into a panel; module 8's
  sprite collision register would replace the subtraction; module 9 adds the sounds.

## Interrupts (module 7 on)

- **Setup order** (every program of 7.2 and 7.3): `sei`; `lda #%01111111`, `sta $dc0d`,
  `lda $dc0d` (timer off, pending request read away); the vector; the line into `$D012` and
  bit 7 of `$D011` cleared; `lda #%00000001`, `sta $d01a`, `sta $d019` (allow, and forget the
  raster request that is already waiting: without it the first interrupt comes at once, at
  whatever line the beam is on, measured); `cli`.
- **Handlers** start with `lda #%00000001`, `sta $d019`, and end with `jmp $ea81`, or `jmp $ea31`
  once per frame when BASIC should keep its keyboard. A handler for two lines tells them apart
  with `lda $d012` / `cmp` (the value read is the line or the line after it).
- **Main program:** it either returns to BASIC (7.1, 7.2; checked with `stop: frames`) or ends in
  `stay: jmp stay` (7.3). The game's frame work is `tick`, called from the interrupt at line 251.
- **Where a change lands** (measured): an interrupt at line L changes a colour by the end of line
  L + 1 (L + 2 on a bad line). Lesson text says "from line L + 3 on"; `picture` checks keep 3 lines
  away (docs/lesson-format.md, "Picture checks").
- **`court`** (`court.asm`, 7.3, a library file): like `field`, but the top wall is row 3, and rows
  0 to 2 stay empty for a panel. The ball turns at Y 82 at the top. Labels taken: `court`, `ctop`,
  `cside`. The panel's text is on row 1 (`$0428` on).
- **Decimal mode:** `rti` restores the interrupted program's flags, so a `sed` in a handler does not
  leak out; it does stay on inside the handler, and the CPU does not clear D on an interrupt (both
  measured). A handler puts `cld` right after its decimal add.
- **In the debugger:** a breakpoint inside a handler stops once per interrupt, also after the
  program returned to BASIC. At such a stop the X box holds the stack pointer the KERNAL's `tsx`
  left there, not the interrupted program's X. `node scripts/try-module-7.mjs` (after
  `npm run build`) tries the Run steps of the three lessons in Chromium.

## Bricks and states (module 8)

- **`cell` and `look`** (`cell.asm`, a library file from 8.2 on): `cell` puts the cell under the
  middle of the ball into `col` (`$C016`) and `row` (`$C017`); `look` returns that cell's screen
  code in A (changes Y, `$FB`, `$FC`). Include `cell.asm` before `plot.asm`.
- **`ball.asm`** (library, all lessons): `showball`, `moveball`, `bouncex`, `bouncey` (with
  `turny`, called on its own to turn the ball round), `wait`, and the ball's picture at `$2000`.
  Include it last. It is the 6.4 project cut into a file (checked in `facts-module-8.test.ts`).
- **The wall:** bricks are 4 cells wide, 8 per row at columns 4, 8 … 32, on rows 5 to 9; the table
  `map` has one byte per brick, 0 or the colour (red, orange, yellow, green, cyan: not blue, which
  is the background). `wall` draws it and counts `left` (`$C023`; `bnum`, `bcol`, `brow` at
  `$C024`–`$C026`). The hit brick starts at `col and #%11111100`.
- **Characters:** the set is copied from the ROM to `$3000` (`$D018` = `%00011100`), with `$40`,
  `$41`, `$42` (brick left end, middle, right end) and `$43`, `$44` (the paddle's ends) replaced,
  at `$3200` on. A brick is told by its screen code, `$40` to `$42`.
- **The project (8.5):** `state` `$C030` (0 title, 1 playing, 2 ball lost, 3 game over), `timer`
  `$C031`, `lives` `$C032`, `jump` `$C040`/`$C041`, `paddle` `$C000`. Library `bricks.asm`
  (`setchars`, `wall`, `brick`, `hitbrick`, `smash`, the characters) and `paddle.asm` (`movepad`,
  `drawpad`, `hitpad`: the paddle is 5 cells on row 22, the ball turns at Y 218 to 225 when the
  cell under its middle is not a space). `serve` starts the ball at X 176, Y 134, up and right.
- **Measured timeline** (fire in frames 3 to 5): playing from frame 4, first brick at frame 9; a
  ball left alone is lost at frame 64, the third at 258, game over at 278. With the joystick
  held right in frames 10 to 24 the paddle returns the ball at frame 56.
- **Known limits, for T-088:** a hit always turns `dy`, also from the side; the paddle does not
  change `dx`; the ball's middle is the only point tested, so it sinks 4 pixels into a brick
  before the brick goes.
- **In the browser:** `node scripts/try-module-8.mjs` (after `npm run build`) tries the Run steps
  of the five lessons in Chromium. A program that returns to BASIC over the playfield leaves
  READY. on it (8.3, 8.4): the lesson text does not hide that.

## Sound (module 9)

- **Checks:** `kind: sid` (what was last stored to a voice, and whether its envelope is above 0)
  and the prediction measures `{ kind: sid, register }` and `{ kind: sid, envelope }`
  (`docs/lesson-format.md`, "SID checks"). `memory` checks cannot see the SID: it reads as 0.
- **`wait.asm`** (library, 9.1 to 9.3): `wait` alone, for programs without the ball.
- **The driver** (`sfx.asm`, a library file in the 9.3 project; written out in the 9.3 Run and
  Modify programs): `sfxinit` (volume 15, attack 0, decay 0, sustain 15, release 0), `sfx` (X =
  the effect's number: gate off, frequency byte, step, time, waveform with the gate), `sfxtick`
  (once per frame: adds the step to the frequency's high byte, counts the time down, gate off at
  0). Bytes: `sfxtime` `$C050`, `sfxfreq` `$C051`, `sfxstep` `$C052`. Tables in the learner's
  file: `efreq`, `ewave`, `etime`, `estep`. All effects on voice 1; voices 2 and 3 are free.
- **The project's effects:** 0 bounce (triangle, `$20`, 3 frames), 1 brick (noise, `$28`, 6
  frames, step `$FC`), 2 lost ball (sawtooth, `$18`, 20 frames, step `$FF`).
- **Hits in the carry flag:** the 9.3 copies of `ball.asm`, `bricks.asm` and `paddle.asm` differ
  from module 8's only in this: `bouncex`, `bouncey`, `hitbrick` and `hitpad` return with carry
  set after a hit and clear otherwise, and `turny` is a subroutine of its own
  (`facts-module-9.test.ts` compares the files). T-088 should start from these.
- **Measured timeline** (the 8.5 one, unchanged): brick noise at frames 9 and 103, paddle bounce
  at 56, wall bounce at 80 (fire in 3 to 5, right in 10 to 24); lost balls at 64, 152 and 258.
- **Nobody has listened** to the effects (T-138): pitch, envelope and silence are measured from
  the emulator's samples and registers, but whether they sound good is for a human to say.
- **In the browser:** `node scripts/try-module-9.mjs` (after `npm run build`) tries the Run steps
  in Chromium, including the Sound switch.

## Breakout (lesson 10.1, T-088)

- **The learner starts from an empty `main.asm`.** The brief fixes what the tests read: the
  screen, the codes of bricks and paddle, and the bytes in its memory map.
- **The tests place the ball** with `set` in a run's input (ADR-0025), so a milestone is judged
  in a few frames. An early milestone's tests also hold for the later programs: the title is text
  shown while the first ball waits, not a state of its own, and the speed changes from level 2.
- **Different from module 8:** the game tests the cell the ball is about to enter (over it flying
  up, under it flying down), so it does not sink into a brick; the paddle's five cells set `dx`
  (−3, −2, unchanged, +2, +3); there is no bottom wall; the side walls turn the ball only when it
  flies towards them, because the paddle can send it back to a wall it still touches and it would
  then stay there. A hit from the side still turns `dy`: a rule of the game, said in the brief.
- **The reference solutions:** the seven directories share their code, so a fix usually has to go
  into several of them.
- **Played:** by a bot for 33 000 frames (eleven walls cleared, no missed frame, `left` always the
  number of bricks on the screen); by `scripts/play-breakout.mjs` in the lesson walk; and the
  exported file in VICE 3.9 (x64sc), from the title to GAME OVER.

## What the emulator does not do (T-012, ADR-0008)

Lessons must stay away from these; `src/emulator/machine.test.ts` ("known gaps of the core") pins
the first two down.

- **Colour RAM's upper four bits.** The chip stores 4 bits per cell. A byte read from
  `$D800`–`$DBFF` has the colour in its low nibble and 1s in the upper one (`$F7` for yellow); a
  real C64 shows whatever was left on the bus there ("Mapping the Commodore 64", 55296). So a
  lesson that reads a colour back masks it with `and #$0f`, and no text quotes the upper nibble as
  a fact about the C64 (1.4 says "1s in this emulator"). Checks compare only the low nibble.
- **No time-of-day clocks, no serial port.** `$DC08`–`$DC0B` and `$DD08`–`$DD0B` do not count,
  and the CIAs' serial registers (`$DC0C`, `$DD0C`) do nothing. Time in a lesson is frames
  (`wait`) or a CIA timer. No disk or tape either: programs reach the C64 through the editor.
- **VIC-II edge cases** the core fails in the VICE test suite: opening the side borders, the exact
  horizontal place of a colour change in the middle of a line, some effects of a delayed bad line
  (changing `$D011`'s scroll bits around a bad line). Lessons split the screen between lines,
  hide a split behind a wall row or the border (7.3), say "from line L + 3 on" and never show a
  split inside a line; no lesson scrolls with `$D011` near a split without trying it in VICE
  first.

## Programs that never return (module 5 on)

- The frame loop: `sei` first, then `loop: jsr wait`, the frame's work, `jmp loop`. `wait` waits
  for raster line 250 (it first lets line 250 go by, so a short pass cannot run twice in a frame).
  Each lesson program carries its own copy of `wait` after the main loop.
- Exercises use `stop: frames`; keep the runs of one exercise well under 300 frames in total
  (about 5 ms of emulation per frame). Joystick exercises set `keys: joystick`; the lesson text
  still says "click the C64 screen", the arrow keys and SPACE or Ctrl for fire.
- Keys: lessons read the matrix (`$DC00` line, `$DC01` keys), never `GETIN`, which needs the
  KERNAL interrupt that `sei` turned off and reports a key once instead of while held (5.3,
  checked in `facts-module-5.test.ts`). Note that a line value written to `$DC00` also shows in
  `$DC00`'s bits when the joystick is read afterwards (e.g. `%11111101` reads as "down" held):
  rewrite `$DC00` or read the joystick first when a program uses both.
- Frame-exact checks: a waited-for line comes once per frame, but where in the frame depends on
  the program, so leave a frame of slack after the input changes (`every: 6-14` for input on
  frames 5–14), and allow 2–3 frames at the start for the first drawing.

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

In a program that never returns (module 5 on), **To rts** runs until Pause: don't send the learner
to it. A breakpoint inside the frame loop stops once per frame, and ▶ runs to the next frame. A
breakpoint condition such as `a = $7b` on the `and` after `lda $dc00` stops only when the joystick
is held (5.2, 5.3): the learner presses Assemble & run, clicks the C64 screen and holds the key.

Lesson 0.2 (Run) introduces Assemble & step and To rts, 1.1 (Run) teaches Step and breakpoints;
later lessons refer to them briefly. Don't rely on the C64 picture while paused (it can be half drawn, T-022) or on
the exact wording of check messages.
