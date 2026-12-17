---
title: Your own characters

predictions:
  - id: copies
    question: How many times does the line at `copy` run?
    answer: 256
    measure: { kind: executions, label: copy }
    explain: >-
      X goes from 0 round to 0 again, as in `clear`. Each pass copies 8 bytes, one from each of
      the 8 pages: 2048 bytes in all.
  - id: own
    question: And the line at `own`?
    answer: 24
    measure: { kind: executions, label: own }
    explain: Three characters of 8 bytes each.
  - id: first
    question: 'What is at `$3200` when the program ends? Answer in hex.'
    answer: $7f
    measure: { kind: memory, address: $3200 }
    explain: >-
      `$3200` is `$3000` + `$40` × 8: the top row of character `$40`. The program's first byte at
      `mine` is `%01111111`.

exercises:
  run:
    starter: chars.asm
    library: [wall.asm, plot.asm, field.asm]
    stop: frames
    frames: 8
    checks:
      - id: copied
        title: The letter A is copied to $3008
        kind: memory
        range: $3008-$300f
        equals: [$18, $3c, $66, $7e, $66, $66, $66, $00]
      - id: mine
        title: The three brick characters are at $3200
        kind: memory
        range: $3200-$3217
        equals:
          [
            $7f,
            $ff,
            $ff,
            $ff,
            $ff,
            $ff,
            $7f,
            $00,
            $ff,
            $ff,
            $ff,
            $ff,
            $ff,
            $ff,
            $ff,
            $00,
            $fc,
            $fe,
            $fe,
            $fe,
            $fe,
            $fe,
            $fc,
            $00,
          ]
      - id: switched
        title: The VIC-II reads its characters at $3000
        kind: memory
        range: $d018
        equals: $0c
        mask: $0e
      - id: brick
        title: The first brick is made of $40, $41, $41, $42
        kind: memory
        range: $04cc-$04cf
        equals: [$40, $41, $41, $42]
      - id: line
        title: The last line of row 5 shows the background between the bricks
        kind: picture
        line: 98
        where: screen
        equals: 6
      - id: io
        title: The I/O chips are back at $D000
        kind: memory
        range: $01
        equals: $04
        mask: $04

  modify:
    solution: chars-flat.asm
    library: [wall.asm, plot.asm, field.asm]
    stop: frames
    frames: 8
    checks:
      - id: flat
        title: The three brick characters are 6 lines high
        kind: memory
        range: $3200-$3217
        equals:
          [
            $7f,
            $ff,
            $ff,
            $ff,
            $ff,
            $7f,
            $00,
            $00,
            $ff,
            $ff,
            $ff,
            $ff,
            $ff,
            $ff,
            $00,
            $00,
            $fc,
            $fe,
            $fe,
            $fe,
            $fe,
            $fc,
            $00,
            $00,
          ]
      - id: line
        title: Line 97, the seventh of row 5, shows the background
        kind: picture
        line: 97
        where: screen
        equals: 6
      - id: still
        title: Line 96 still shows the red bricks
        kind: picture
        line: 96
        where: screen
        equals: 2
    hints:
      - >-
        Only the bytes at `mine` change. Each character loses its seventh row, and the round
        corners move up one row.
      - check: flat
        text: >-
          Left end: rows 1 to 5 stay, row 6 `%01111111`, rows 7 and 8 `%00000000`. Middle: six
          full rows, two empty ones. Right end: rows 1 to 5 stay, row 6 `%11111100`, then two empty rows.

  make:
    starter: paddle.asm
    solution: paddle-solution.asm
    library: [wall.asm, plot.asm, field.asm]
    stop: frames
    frames: 8
    checks:
      - id: left-end
        title: Character $43 is the paddle's left end
        kind: memory
        range: $3218-$321f
        equals: [$3f, $7f, $ff, $ff, $ff, $ff, $7f, $3f]
      - id: right-end
        title: Character $44 is the paddle's right end
        kind: memory
        range: $3220-$3227
        equals: [$fc, $fe, $ff, $ff, $ff, $ff, $fe, $fc]
      - id: paddle
        title: The paddle on row 22 is $43, three solid blocks, $44
        kind: memory
        range: $0781-$0785
        equals: [$43, $a0, $a0, $a0, $44]
      - id: white
        title: It is white
        kind: ink
        range: $0781-$0785
        equals: 1
      - id: bricks
        title: The brick characters are unchanged
        kind: memory
        range: $3200-$3217
        equals:
          [
            $7f,
            $ff,
            $ff,
            $ff,
            $ff,
            $ff,
            $7f,
            $00,
            $ff,
            $ff,
            $ff,
            $ff,
            $ff,
            $ff,
            $ff,
            $00,
            $fc,
            $fe,
            $fe,
            $fe,
            $fe,
            $fe,
            $fc,
            $00,
          ]
    hints:
      - >-
        Three steps: the 16 new bytes after the brick characters at `mine`, a longer `own` loop,
        and the two new screen codes where the paddle is drawn.
      - check: left-end
        text: >-
          The bytes of `$43` must come right after those of `$42`, because the `own` loop copies
          `mine` in one piece to `$3200`. And the loop must copy 5 characters now: `cpx #40`.
      - check: right-end
        text: >-
          Compare your rows with the picture in the task: the right end is the left end's mirror
          image, `%11111100` in its first and last row.
      - check: paddle
        text: "The paddle's ends are drawn with `lda #$a0`. Make them `lda #$43` and `lda #$44`."

introduces:
  addresses: [$d018]

quiz:
  recall:
    - id: sprite-row
      question: >-
        In a sprite's data, a byte `%11110000` shows as four pixels on the left and four empty
        ones. Which bit is the leftmost pixel?
      answer: 7
    - id: a-code
      question: What is the screen code of the letter A?
      answer: 1
    - id: times-8
      question: 'What is `$40` × 8? Answer in hex.'
      answer: $200
      notation: hex

review:
  - id: char-bytes
    question: How many bytes is one character?
    answer: 8
  - id: char-address
    question: >-
      The character set is at `$3000`. At which address do the 8 bytes of screen code `$41`
      start? Answer in hex.
    answer: $3208
    notation: hex
  - id: d018
    question: Which register tells the VIC-II where the character set is?
    answer: $d018
  - id: rom-switch
    question: >-
      Bit 2 of `$01` is cleared. What does the CPU see at `$D000`–`$DFFF`?
    choices: [the character ROM, the VIC-II and the other I/O chips, the KERNAL]
    answer: the character ROM
  - id: why-sei
    question: Why does the program do `sei` before it clears bit 2 of `$01`?
    choices:
      - the KERNAL's interrupt uses the I/O chips, which are away
      - the copy would be too slow otherwise
      - the VIC-II cannot draw during an interrupt
    answer: the KERNAL's interrupt uses the I/O chips, which are away
  - id: set-size
    question: How many bytes is a set of 256 characters?
    answer: 2048
---

## Recall

From lessons 1.3, 3.5 and 6.1.

## Learn

### What a character is

A character is a picture of 8 by 8 pixels, stored like a small sprite: 8 bytes, one per row from
the top, the leftmost pixel in bit 7. A 1 shows the cell's colour from colour RAM, a 0 the
background. The letter A, screen code 1, is:

```
%00011000
%00111100
%01100110
%01111110
%01100110
%01100110
%01100110
%00000000
```

A character set is 256 such pictures, 2048 bytes, in the order of the screen codes: the 8 bytes of
screen code n start at the set's address + n × 8. For each cell, the VIC-II takes the screen code
from screen RAM and looks the picture up in the set.

### Where the set is: `$D018`

Bits 1 to 3 of `$D018` say where the set is: their value × `$0800`. After switching on, they hold
`%010`, and `%010` × `$0800` is `$1000`. There the VIC-II sees the character ROM, which a program
cannot change. (That is also why lesson 6.1 kept the sprite's picture out of `$1000`–`$1FFF`.)

The upper four bits say where screen RAM is, × `$0400`. They hold `%0001`, for `$0400`, and stay
as they are:

```
lda #%00011100
sta $d018 ; characters at $3000
```

`%110` × `$0800` is `$3000`. From then on the VIC-II draws every cell from the 2048 bytes at
`$3000`–`$37FF`, which is RAM: change a byte there and every cell with that screen code changes
on the screen.

### A copy of the ROM's set

With nothing but your own characters at `$3000`, letters and digits would be gone. So the program
first copies the ROM's set there and then replaces the few characters it wants.

The CPU cannot normally read the character ROM. It sits at `$D000`–`$DFFF`, the same addresses as
the VIC-II, the CIAs and colour RAM, and a switch decides which of the two the CPU sees: bit 2 of
address `$01`. Set, as it normally is: the I/O chips. Clear: the character ROM.

```
sei
lda $01
and #%11111011 ; the ROM
sta $01
...            ; copy
lda $01
ora #%00000100 ; I/O again
sta $01
cli
```

While the ROM is switched in, the I/O chips are away. The KERNAL's interrupt reads the CIA at
`$DC0D` to say "seen" (lesson 7.2); with the ROM there instead, that would not work. So
interrupts stay off for the copy.

The copy itself is `clear` from lesson 4.5 with a load in front of each store, 8 pages instead of
4:

```
copy: lda $d000,x
      sta $3000,x
      lda $d100,x
      sta $3100,x
      ...
      inx
      bne copy
```

### Your characters over the copy

The bricks get three characters: a left end with round corners, a middle, and a right end that
leaves the last pixel column empty. The last row of all three is empty. That gives every brick an
edge of its own, where four solid blocks ran into their neighbours.

The program takes the screen codes `$40`, `$41` and `$42` for them, three graphics characters the
game does not need. Their bytes belong at `$3000` + `$40` × 8 = `$3200`, and the `own` loop copies
24 bytes from the table `mine` there.

### The Characters tab

Under the C64 screen, the **Characters** tab does for characters what the Sprites tab does for
sprites. **Draw** is a grid of 8 by 8 pixels, **Insert at cursor** puts the bytes into the editor,
and **In the C64** shows the 256 characters the VIC-II uses at the moment, and where it reads them.

## Predict

Read the program up to `sta $d018`.

## Run

Press **Assemble & run**: the wall appears as before, but every brick has round corners and a gap
to its neighbours.

Open the **Characters** tab under the C64 screen and press **In the C64**. It says "Characters at
$3000". Click the character with the screen code `$40` in the table: the left end of a brick.

Click the C64 screen and type some letters: they look as always, because they are copies of the
ROM's.

## Modify

Make the bricks flatter: 6 lines high, with 2 empty lines below them. The round corners stay in
the first and the last line of the brick.

## Make

Give the paddle round ends. The program draws a paddle of five solid blocks on row 22. Draw two
more characters, `$43` for its left end and `$44` for its right end:

```
$43         $44
..XXXXXX    XXXXXX..
.XXXXXXX    XXXXXXX.
XXXXXXXX    XXXXXXXX
XXXXXXXX    XXXXXXXX
XXXXXXXX    XXXXXXXX
XXXXXXXX    XXXXXXXX
.XXXXXXX    XXXXXXX.
..XXXXXX    XXXXXX..
```

In the **Characters** tab, press **Draw** and click `$43` in the table of screen codes. It starts
with its shape from the ROM: press **Clear** and draw the left end. Press **+**, click `$44`, and
draw the right end the same way. Then put the cursor on the empty line after the bytes of `$42` and
press **Insert at cursor**: both characters go into the program, each with a comment and a label.

Make the `own` loop copy all five characters, and draw the paddle's ends with the new screen
codes.
