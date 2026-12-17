---
title: A sprite

predictions:
  - id: pointer
    question: What is in `$07F8` after the program has run? Answer in hex.
    answer: $80
    measure: { kind: memory, address: $07f8 }
    explain: >-
      The program stores `$80` there: sprite 0's pointer. The video chip multiplies it by 64 and
      finds the picture at `$80` × 64 = `$2000`.
  - id: row-two
    question: >-
      The picture starts at `$2000`. What is in `$2003`, the first byte of its second row? Answer
      in hex.
    answer: $FF
    measure: { kind: memory, address: $2003 }
    explain: >-
      A row is 3 bytes, so the second row starts at `$2003`. Its first byte holds the square's
      eight pixels of that row: `%11111111`, `$FF`. The other two bytes of the row are 0.
  - id: on
    question: What is in `$D015` after the program has run?
    answer: 1
    measure: { kind: memory, address: $d015 }
    explain: >-
      `%00000001`: bit 0 is set, so sprite 0 is on, and the other seven bits are 0, so sprites 1
      to 7 are off.

exercises:
  run:
    starter: square.asm
    checks:
      - id: returns
        title: The program returns to BASIC
        kind: returns
        frames: 2
      - id: sprite
        title: Sprite 0 is on, white, at X 176, Y 138
        kind: sprite
        sprite: 0
        on: true
        x: 176
        y: 138
        colour: 1
      - id: data
        title: Its picture is at $2000
        kind: sprite
        sprite: 0
        data: $2000
      - id: square
        title: The picture's first row starts with 8 pixels
        kind: memory
        range: $2000-$2002
        equals: [$ff, 0, 0]

  modify:
    solution: ball.asm
    checks:
      - id: returns
        title: The program returns to BASIC
        kind: returns
        frames: 2
      - id: sprite
        title: Sprite 0 is still on, white, at X 176, Y 138, its picture at $2000
        kind: sprite
        sprite: 0
        on: true
        x: 176
        y: 138
        colour: 1
        data: $2000
      - id: corner
        title: The top-left pixel is empty, so the picture is round, not the square
        kind: memory
        range: $2000
        mask: $80
        equals: 0
      - id: across
        title: Row 3 of the ball reaches from column 0 to column 7
        kind: memory
        range: $2009
        mask: $81
        equals: $81
      - id: drawn
        title: The ball fills rows 0 to 7 and no column past 7
        kind: count
        range: $2000-$2017
        values: $01-$ff
        min: 8
        max: 8
      - id: below
        title: Rows 8 to 20 are empty
        kind: count
        range: $2018-$203e
        values: $01-$ff
        max: 0
    hints:
      - >-
        Draw in the Sprites tab, then delete the square's lines from the editor: from the comment
        `; sprite "square"` down to the line with `.byte 0` and the padding comment. Put the cursor
        on the empty line under `* = $2000` and press **Insert at cursor**.
      - check: corner
        text: >-
          A ball 8 pixels across leaves its four corners empty: in the top row only the middle four
          pixels are set, `%00111100`. The first byte at `$2000` must not have its bit 7 set.
      - check: across
        text: >-
          The ball is 8 pixels wide at the left of the grid. The first byte of row 3 is at `$2009`,
          and its bits 7 and 0 are the pixels in columns 0 and 7.
      - check: drawn
        text: >-
          Each of the rows 0 to 7 has pixels in its first byte only, columns 0 to 7. A pixel further
          right goes into the row's second or third byte: click it again to clear it.
      - check: below
        text: >-
          Draw the ball in rows 0 to 7 of the grid only, at the top. If something is drawn lower
          down, **Clear** the grid and draw again, then replace the bytes in the editor.
      - check: sprite
        text: >-
          The ball's bytes must come after `* = $2000`, and the lines above it stay as they were.
          If the editor shows two `* =` lines with the same address, delete the old picture.
      - diagnostic: duplicate-symbol
        text: >-
          A label may be used once. Was the square's `square:` line, or an older ball, left in the
          program? Delete the old picture before inserting the new one.

  make:
    starter: two.asm
    solution: two-solution.asm
    checks:
      - id: returns
        title: The program returns to BASIC
        kind: returns
        frames: 2
      - id: one
        title: Sprite 1 is on, yellow, at X 100, Y 100
        kind: sprite
        sprite: 1
        on: true
        x: 100
        y: 100
        colour: 7
      - id: same
        title: Sprite 1 shows the ball at $2000 too
        kind: sprite
        sprite: 1
        data: $2000
      - id: zero
        title: Sprite 0 is still the white ball at X 176, Y 138
        kind: sprite
        sprite: 0
        on: true
        x: 176
        y: 138
        colour: 1
        data: $2000
      - id: only
        title: Only sprites 0 and 1 are on
        kind: memory
        range: $d015
        equals: '%00000011'
    hints:
      - >-
        Sprite 1 has its own pointer, colour, X and Y: `$07F9`, `$D028`, `$D002` and `$D003`. Its
        bit in `$D015` is bit 1.
      - check: one
        text: >-
          `%00000011` in `$D015` switches on sprites 0 and 1. If you store `%00000010`, sprite 0 goes
          off.
      - check: same
        text: >-
          Both sprites can show the same picture: store `$80` in `$07F9` as well as in `$07F8`.
      - check: zero
        text: >-
          Keep the lines for sprite 0 as they are and add sprite 1's after them, before `sta $d015`.

quiz:
  recall:
    - id: bits
      question: 'Which number has only bit 1 set? Answer in binary.'
      answer: '%00000010'
      notation: binary
    - id: screen
      question: At which address does screen memory start?
      answer: $0400
    - id: hex-80
      question: What is `$80` in decimal?
      answer: 128
      notation: decimal

review:
  - id: pointer-0
    question: Which address holds sprite 0's pointer?
    answer: $07f8
  - id: pointer-3
    question: Which address holds sprite 3's pointer?
    answer: $07fb
  - id: pointer-value
    question: A sprite's picture is at `$2000`. What is its pointer? Answer in hex.
    answer: $80
    notation: hex
  - id: enable
    question: Which address switches the sprites on and off, one bit per sprite?
    answer: $d015
  - id: colour
    question: Which address holds sprite 0's colour?
    answer: $d027
  - id: bytes
    question: How many bytes does a sprite's picture take, without the padding byte?
    answer: 63
  - id: two-on
    question: 'What do you store in `$D015` to switch on sprites 0 and 2 and no others? Answer in binary.'
    answer: '%00000101'
    notation: binary

introduces:
  addresses: [$d000, $d015, $d027, $07f8]
---

## Recall

From lessons 0.1 and 1.3.

## Learn

### A picture on top

A character sits in a cell of 8 by 8 pixels. To move one, the program rubs it out and draws it
again, a whole cell further (lesson 5.4). A **sprite** is a picture of 24 by 21 pixels that the
video chip, the VIC-II, draws on top of the characters, anywhere on the screen, to the pixel. The
C64 has eight of them, sprites 0 to 7. To move a sprite, a program changes two numbers; the
characters under it are left alone ("Commodore 64 Programmer's Reference Guide", chapter 3,
"Sprites").

### The picture: 63 bytes

Each row of a sprite is 24 pixels, 3 bytes. A 1 bit is a pixel in the sprite's colour, a 0 bit
is transparent: the screen shows through. 21 rows of 3 bytes are 63 bytes. The first row of a
square 8 pixels wide, at the left:

```
.byte %11111111,0,0
```

A 64th byte, not used, rounds the picture up to 64 bytes.

### Where the picture is: a multiple of 64

The video chip finds the picture through a **pointer**: one byte that holds the picture's
address divided by 64. So the picture must start at a multiple of 64. This program puts it at
`$2000`, which is 128 × 64, so the pointer is 128, `$80`. The line `* = $2000` before the bytes
puts them there; the memory between the program and `$2000` is left over.

Not every multiple of 64 will do: in `$1000`–`$1FFF` the video chip sees the character ROM
instead of RAM, so a picture there shows the shapes of letters. `$2000` is plain RAM.

The eight pointers are the last 8 bytes of the 1 KB of screen memory, after the 1000 cells:
`$07F8` for sprite 0, `$07F9` for sprite 1, up to `$07FF` for sprite 7.

### On, colour, place

| Address | Sprite 0     | Sprite n        |
| ------- | ------------ | --------------- |
| `$D015` | on: bit 0    | bit n           |
| `$D027` | colour, 0–15 | `$D027` + n     |
| `$D000` | X, from left | `$D000` + 2 × n |
| `$D001` | Y, from top  | `$D001` + 2 × n |

`$D015` holds one bit per sprite: `%00000001` switches on sprite 0 only, `%00000011` sprites 0
and 1. X 176, Y 138 is near the middle of the screen; lesson 6.2 shows how the numbers match the
screen.

### It stays

The video chip draws the sprites again in every frame, from the registers and the picture in
memory. So when the program returns to BASIC and READY. appears, the sprite stays on the screen.
**↺ Reset** clears it.

### The Sprites tab

Under the C64 screen, the **Sprites** tab has three views. **Draw** is a grid of 24 by 21 pixels
to draw a sprite in, and **Insert at cursor** puts its bytes into the editor where the cursor is.
**Bytes** shows the same bytes as text. **In the C64** shows the eight sprites as the C64 has
them: on or off, X and Y, the pointer, the colour and the picture.

## Predict

Read the program. The picture is a white square of 8 by 8 pixels in the sprite's top-left corner.

## Run

Press **Assemble & run**: a white square appears near the middle of the screen, and READY. below
the program's `RUN`.

Open the **Sprites** tab under the C64 screen and press **In the C64**. The card of sprite 0 says
it is on, at X 176 · Y 138, with its pointer `$80` → `$2000`; its colour square is white and its
picture is the square. The cards of the other seven sprites say off.

Put a breakpoint on `sta $d015` (line 14) and press **Assemble & run**. The C64 stops before that
line: the card shows sprite 0's place and pointer, but the sprite is still off. Press **Step**: it
is on. Remove the breakpoint.

## Modify

Replace the square with a ball that you draw, 8 pixels across, in the top-left corner of the
sprite: rows 0 to 7, columns 0 to 7 of the grid. Something like this, one character per pixel:

```
..XXXX..
.XXXXXX.
XXXXXXXX
XXXXXXXX
XXXXXXXX
XXXXXXXX
.XXXXXX.
..XXXX..
```

1. In the **Sprites** tab, press **Draw**. Click the pixels of the ball in the grid; a click on a
   pixel that is already set clears it again.
2. In the editor, delete the square: the lines from `; sprite "square"` down to the line with
   `.byte 0`. Leave the cursor on the empty line under `* = $2000`.
3. Press **Insert at cursor** in the Sprites tab: the ball's bytes go into the program there.
4. Press **Assemble & run**.

The ball stays in the top-left corner because from lesson 6.2 on, X and Y are the ball's
top-left pixel.

## Make

Show the same ball twice. Sprite 1 shows the same picture as sprite 0, in yellow (7), at X 100
and Y 100. Sprite 0 stays where it is, and only sprites 0 and 1 are on.
