---
title: The 9th bit of X

predictions:
  - id: d000
    question: What is in `$D000` at the end, with the ball at X 336?
    answer: 80
    measure: { kind: memory, address: $d000 }
    explain: >-
      336 does not fit into a byte. 336 = 256 + 80: `$D000` holds the low 8 bits, 80, and bit 8,
      the 256, is in `$D010`.
  - id: d010
    question: And what is in `$D010`?
    answer: 1
    measure: { kind: memory, address: $d010 }
    explain: >-
      Bit 0 of `$D010` is bit 8 of sprite 0's X. It is 1 from X 256 on.
  - id: carries
    question: How many times does `inc ballxh` run?
    answer: 1
    measure: { kind: executions, line: 34 }
    explain: >-
      Once, in the frame when `ballx` goes from 255 to 0. `inc ballx` runs once per pixel, 136
      times from 200 to 336, and `bne loop` jumps over `inc ballxh` every time but that one.

exercises:
  run:
    starter: across.asm
    library: [plot.asm]
    stop: frames
    frames: 150
    checks:
      - id: shown
        title: Sprite 0 is on, the white ball at $2000, at Y 138
        kind: sprite
        sprite: 0
        on: true
        y: 138
        colour: 1
        data: $2000
        after: 3
      - id: moves
        title: It moves one pixel right per frame, past X 255
        kind: sprite-moves
        sprite: 0
        dx: 1
        dy: 0
        every: 3-137
      - id: stops
        title: It stops at X 336, the last column
        kind: sprite
        sprite: 0
        x: 336
        every: 140-150

  modify:
    solution: across2.asm
    library: [plot.asm]
    stop: frames
    frames: 80
    checks:
      - id: moves
        title: The ball moves two pixels right per frame, past X 255
        kind: sprite-moves
        sprite: 0
        dx: 2
        dy: 0
        every: 3-69
      - id: stops
        title: It stops at X 336
        kind: sprite
        sprite: 0
        x: 336
        every: 72-80
    hints:
      - >-
        Lesson 3.3: add 2 to the low byte with `clc` and `adc #2`, then add the carry to the high
        byte with `adc #0`. Here the high byte is `ballxh`.
      - check: moves
        text: >-
          Put a breakpoint on `sta $d000` and press **Assemble & run**, then ▶ a few times: `ballx`
          (`$C010`) must go up by 2 each time, and `ballxh` (`$C011`) must become 1 when it passes
          255.
      - check: stops
        text: >-
          200 + 2 + 2 + … reaches 336 exactly, so `cmp #80` still finds it. Keep the test of
          `ballxh` and `ballx` before the move.

  make:
    starter: left.asm
    solution: left-solution.asm
    library: [plot.asm]
    stop: frames
    frames: 170
    checks:
      - id: moves
        title: The ball moves two pixels left per frame, past X 256
        kind: sprite-moves
        sprite: 0
        dx: -2
        dy: 0
        every: 3-157
      - id: stops
        title: It stops at X 24, the first column
        kind: sprite
        sprite: 0
        x: 24
        every: 160-170
      - id: inside
        title: It never goes past X 24
        kind: sprite
        sprite: 0
        x: 24-336
        every: 2-170
    hints:
      - >-
        Two pixels left is a 16-bit subtraction (lesson 3.3): `sec`, subtract 2 from `ballx` with
        `sbc #2`, then `sbc #0` from `ballxh` takes the borrow.
      - check: moves
        text: >-
          Watch the ball's X in the **In the C64** view of the Sprites tab. If it jumps from 256 to
          510 instead of 254, the borrow did not reach `ballxh`: the `sbc #0` must come right after
          the low byte's `sbc`, with no `sec` or `clc` between them.
      - check: stops
        text: >-
          X 24 has bit 8 clear: stop when `ballxh` is 0 and `ballx` is 24. Test `ballxh` first:
          with `ballxh` = 1, `ballx` = 24 is X 280.
      - check: inside
        text: >-
          Test before you move, as the Run program does: `lda ballxh`, `bne move`, then
          `lda ballx`, `cmp #24`, `beq loop`.

quiz:
  recall:
    - id: hex-150
      question: What is `$0150` in decimal?
      answer: 336
      notation: decimal
    - id: inc-wraps
      question: '`inc` turns a byte holding 255 into 0. Is Z set afterwards?'
      choices: ['yes', 'no']
      answer: 'yes'

review:
  - id: d010
    question: Which address holds bit 8 of the sprites' X positions?
    answer: $d010
  - id: x-300
    question: Sprite 0 should be at X 300. What goes into `$D000`?
    answer: 44
    notation: decimal
  - id: bit-3
    question: Which bit of `$D010` is bit 8 of sprite 3's X?
    answer: 3
  - id: column-1
    question: Which X puts a sprite's left edge on the left edge of column 1?
    answer: 32
  - id: row-1
    question: Which Y puts a sprite's top on the top of row 1?
    answer: 58
  - id: hidden
    question: 'A sprite is at X 10. What does the screen show of it?'
    choices: [all of it, part of it, nothing]
    answer: part of it

introduces:
  addresses: [$d010]
---

## Recall

From lessons 2.1 and 3.3.

## Learn

### X and Y on the screen

X counts pixels from the left, Y from the top, and they say where the sprite's top-left pixel is.
X 24, Y 50 is the top-left pixel of the text area, the corner of the cell in row 0, column 0. A
cell is 8 pixels each way, so the cell in column c and row r starts at

```
X = 24 + 8 × c
Y = 50 + 8 × r
```

Column 1 starts at X 32, row 11 at Y 138, and the last cell, column 39 and row 24, at X 336 and
Y 242. The border is drawn over the sprites: a sprite left of X 24, above Y 50 or past the right
or bottom edge of the text area is hidden behind it, or the part of it that sticks out is. A whole
sprite, 24 by 21 pixels, is seen from X 24 to X 320 and from Y 50 to Y 229; the ball, 8 by 8 in
the top-left corner, from X 24 to X 336 and from Y 50 to Y 242.

### X needs 9 bits

The text area ends at X 343, and a byte stops at 255. So each sprite's X has a 9th bit, bit 8,
worth 256. The low 8 bits are in `$D000` (sprite 0), and the eight sprites' bit 8 share one
register, `$D010`: bit 0 for sprite 0, bit 1 for sprite 1, and so on. X 300 is 256 + 44: `$D000`
holds 44 and bit 0 of `$D010` is 1. Y needs no 9th bit: the last pixel row of the text area is
Y 249. (That is raster line 250: a sprite's top row is drawn on line Y + 1.)

### Two bytes for X

The program keeps the ball's X in two bytes, as lesson 3.3 kept a 16-bit number: `ballx`
(`$C010`) holds the low 8 bits and `ballxh` (`$C011`) bit 8, 0 or 1. One pixel right is a 16-bit
add of 1:

```
inc ballx   ; low byte + 1
bne done    ; not 0: no carry
inc ballxh  ; 255 + 1: bit 8
done:
```

Each frame the program copies both into the video chip: `ballx` into `$D000`, `ballxh` into
`$D010`. As `ballxh` is 0 or 1, that sets or clears bit 0 and clears the bits of sprites 1 to 7.
With one sprite that is right.

## Predict

Read the program. The ball starts at X 200, Y 138 and the run lasts 150 frames, three seconds.

## Run

Press **Assemble & run**: the ball crosses the right half of row 11 and stops in the last column.

Open the **Sprites** tab and press **In the C64**: sprite 0's card shows its X going up while the
ball moves, and 336 at the end. Put a breakpoint on `inc ballxh` (line 34) and press
**Assemble & run**. The C64 stops once, in the frame when `ballx` goes from 255 to 0: the card
says X 255. Type `$C010` into the address field above the memory view: `ballx` is `$00` already,
`ballxh` next to it still `$00`. Press **Step**: `ballxh` is `$01`. Remove the breakpoint and
press ▶: the card's X goes on from 256 to 336.

Now turn `sta $d010` (line 26) into a comment, `;sta $d010`, and press **Assemble & run**. At
X 255 the ball vanishes: `$D000` goes back to 0 and bit 8 is never set, so the video chip puts the
ball at X 0, behind the left border. It comes out at the left edge and stops at X 80. Take the `;`
away again.

## Modify

Make the ball move two pixels per frame. It still starts at X 200 and stops at X 336.

## Make

The ball starts at X 336, the last column. Make it move left, two pixels per frame, past X 256 to
X 24, the first column, and stop there.
