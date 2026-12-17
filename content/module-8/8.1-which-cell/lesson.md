---
title: Which cell?

predictions:
  - id: col
    question: The ball is at X 300, Y 100. What does `cell` put into `col` (`$C016`)?
    answer: 35
    measure: { kind: memory, address: $c016 }
    explain: >-
      The middle of the ball is at X 304. 304 − 24 = 280 pixels from the screen's left edge, and
      280 ÷ 8 = 35.
  - id: row
    question: And into `row` (`$C017`)?
    answer: 6
    measure: { kind: memory, address: $c017 }
    explain: >-
      The middle is at Y 104. 104 − 50 = 54 pixels from the screen's top edge, and 54 ÷ 8 = 6,
      remainder 6.

exercises:
  run:
    starter: mark.asm
    library: [plot.asm, ball.asm]
    checks:
      - id: ball
        title: The ball is at X 300, Y 100
        kind: sprite
        sprite: 0
        on: true
        x: 300
        y: 100
      - id: cell
        title: col is 35 and row is 6
        kind: memory
        range: $c016-$c017
        equals: [35, 6]
      - id: block
        title: A solid block is on row 6, column 35
        kind: memory
        range: $0513
        equals: $a0
      - id: red
        title: It is red
        kind: memory
        range: $d913
        equals: 2
      - id: returns
        title: The program returns to BASIC
        kind: returns
        frames: 10

  modify:
    solution: mark-yellow.asm
    library: [plot.asm, ball.asm]
    checks:
      - id: ball
        title: The ball is at X 60, Y 200
        kind: sprite
        sprite: 0
        on: true
        x: 60
        y: 200
      - id: block
        title: A solid block is on row 19, column 5
        kind: memory
        range: $06fd
        equals: $a0
      - id: yellow
        title: It is yellow
        kind: memory
        range: $dafd
        equals: 7
      - id: old
        title: Row 6, column 35 is empty
        kind: memory
        range: $0513
        equals: $20
      - id: returns
        title: The program returns to BASIC
        kind: returns
        frames: 10
    hints:
      - >-
        Three numbers change: the ball's X, its Y and the colour in `$02`. `cell` works out the
        column and the row by itself.
      - check: ball
        text: >-
          60 fits into one byte, so `ballxh` becomes 0. `lda #<60` and `lda #>60` do that for
          you: the low byte of 60 is 60 and its high byte is 0.
      - check: yellow
        text: Yellow is colour 7 (lesson 0.3).

  make:
    starter: trail.asm
    solution: trail-solution.asm
    library: [plot.asm, field.asm, ball.asm]
    stop: frames
    frames: 40
    checks:
      - id: early
        title: A dot is on row 7, column 28
        kind: memory
        range: $0534
        equals: $2e
      - id: right
        title: A dot is on row 9, column 32
        kind: memory
        range: $0588
        equals: $2e
      - id: far-right
        title: A dot is on row 11, column 37
        kind: memory
        range: $05dd
        equals: $2e
      - id: wall
        title: The left wall is whole on row 9
        kind: memory
        range: $0568
        equals: $a0
      - id: left-empty
        title: Row 10, columns 1 to 10 are empty
        kind: memory
        range: $0591-$059a
        equals: $20
    hints:
      - >-
        Look at where the dots go wrong: at column 32. The ball's X is 276 there, and X − 20 is
        256: the first number that does not fit into one byte.
      - check: right
        text: >-
          `cell` in this program throws the 9th bit away: it never looks at `ballxh`. Subtract
          in two bytes, as in the Run program: after `sbc #20`, store the low byte in `col`, then
          `lda ballxh` and `sbc #0`.
      - check: far-right
        text: >-
          The high byte is 0 or 1 now. `lsr` moves that bit into C, and `ror col` moves C into
          `col` from the left. That is the first division by 2; two `lsr col` do the rest.

quiz:
  recall:
    - id: x-of-column
      question: Which X puts a sprite's left edge on column 10 (lesson 6.2)?
      answer: 104
    - id: three-shifts
      question: Three `lsr` in a row divide a number by …?
      answer: 8
    - id: y-of-row
      question: Which Y puts a sprite's top edge on row 12?
      answer: 146

review:
  - id: column-of-x
    question: A sprite's left edge is at X 104. Which column is that?
    answer: 10
  - id: middle
    question: >-
      The ball is 8 pixels wide and its left edge is at X 100. At which X is the pixel `cell`
      looks at?
    answer: 104
  - id: ror-in
    question: '`ror col` moves a bit into `col` from the left. Where does the bit come from?'
    choices: [the C flag, the A register, bit 0 of col]
    answer: the C flag
  - id: nine-bits
    question: The ball is at X 300. What is the low byte of X − 20?
    answer: 24
  - id: row-of-y
    question: The ball's top edge is at Y 100. Which row is its middle in?
    answer: 6
---

## Recall

From lessons 3.5 and 6.2.

## Learn

### From pixels to a cell

Lesson 6.2 went from a cell to pixels: X = 24 + 8 × column, Y = 50 + 8 × row. To find out what the
ball has hit, the program needs the other direction. The ball is at X, Y: which cell of the screen
is that?

Turn the sums round: column = (X − 24) ÷ 8 and row = (Y − 50) ÷ 8, with the remainder thrown
away. Dividing by 8 is three `lsr` (lesson 3.5).

### Which point of the ball

The ball is 8 by 8 pixels, and most of the time it lies across two or four cells. The program
picks one point of it, the middle: 4 pixels right of X and 4 below Y. So:

- column = (X + 4 − 24) ÷ 8 = (X − 20) ÷ 8
- row = (Y + 4 − 50) ÷ 8 = (Y − 46) ÷ 8

### The row: one byte

```
sec
lda bally
sbc #46   ; Y + 4 - 50
lsr
lsr
lsr       ; divided by 8
sta row
```

### The column: nine bits

X goes up to 336, so X − 20 goes up to 316: more than a byte holds. The subtraction takes two
bytes, as in lesson 3.3, and so does the first division by 2:

```
sec
lda ballx
sbc #20   ; X + 4 - 24, low byte
sta col
lda ballxh
sbc #0    ; the high byte: 0 or 1
lsr       ; its bit into C
ror col   ; and into col from the left
lsr col
lsr col
```

After `sbc #0`, A holds the high byte of X − 20, which is 0 or 1. `lsr` moves that bit into C, and
`ror col` shifts `col` right and puts C into its bit 7. Together they divide the 9-bit number by
2, and the result fits into one byte. Two more `lsr col` make it a division by 8.

With the ball at X 300: X − 20 is 280, which is `$118`. The low byte is `$18` and the high byte 1.
`lsr` and `ror col` make `$8C` (140), and the two `lsr col` make 70 and then 35.

### The bug this avoids

A program that forgets the high byte works on most of the screen. At X 300 it takes the low byte
of X, 44, subtracts 20 and divides 24 by 8: column 3, at the other end of the screen. The Make
exercise has this bug.

## Predict

Read the program. It puts the ball at X 300, Y 100 and calls `cell`.

## Run

Press **Assemble & run**: the ball appears near the right edge of the screen, and a red block
shows behind it, at its top right.

Put a breakpoint on `lda #2` (line 28) and press **Assemble & run**. The C64 stops when `cell` has
finished. Type `$C016` into the address field above the memory view: `col` is `$23` (35) and `row`
is `$06`.

## Modify

Put the ball at X 60, Y 200, and make the block yellow.

## Make

The ball flies through the playfield and leaves a dot in every cell its middle passes. It starts
well, but when it gets to the right of the screen the dots appear on the left, and one of them
lands in the left wall. Find the bug in `cell` and fix it.
