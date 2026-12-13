---
title: A wall of bricks

predictions:
  - id: left
    question: What is in `left` (`$C023`) when the program ends?
    answer: 36
    measure: { kind: memory, address: $c023 }
    explain: The table has 40 bytes, and 4 of them are 0. `wall` counts the 36 bricks it draws.
  - id: wone
    question: How many times does the line at the label `wone` run?
    answer: 40
    measure: { kind: executions, label: wone }
    explain: Once per byte of the table, 5 rows of 8.
  - id: gap
    question: 'What is on the screen at row 8, column 12 (`$054C`)? Answer in hex.'
    answer: $20
    measure: { kind: memory, address: $054c }
    explain: >-
      Column 12 belongs to the third brick of the row, columns 12 to 15. Its byte in the table is
      0, so nothing is drawn: the cell keeps its space.

exercises:
  run:
    starter: wall.asm
    library: [plot.asm, field.asm]
    checks:
      - id: top
        title: Row 5 has bricks from column 4 to column 35
        kind: memory
        range: $04cc-$04eb
        equals: $a0
      - id: top-red
        title: They are red
        kind: ink
        range: $04cc-$04eb
        equals: 2
      - id: gap
        title: Row 6 has a gap in columns 16 to 23
        kind: memory
        range: $0500-$0507
        equals: $20
      - id: cyan
        title: Row 9 is cyan
        kind: ink
        range: $056c-$058b
        equals: 3
      - id: count
        title: left is 36
        kind: memory
        range: $c023
        equals: 36
      - id: below
        title: Row 10 is empty
        kind: memory
        range: $0591-$05b6
        equals: $20
      - id: returns
        title: The program returns to BASIC
        kind: returns
        frames: 10

  modify:
    solution: wall-six.asm
    library: [plot.asm, field.asm]
    checks:
      - id: sixth
        title: Row 10 has bricks from column 4 to column 35
        kind: memory
        range: $0594-$05b3
        equals: $a0
      - id: light-blue
        title: They are light blue
        kind: ink
        range: $0594-$05b3
        equals: 14
      - id: count
        title: left is 44
        kind: memory
        range: $c023
        equals: 44
      - id: below
        title: Row 11 is empty
        kind: memory
        range: $05b9-$05de
        equals: $20
      - id: top
        title: Row 5 is still there
        kind: memory
        range: $04cc-$04eb
        equals: $a0
      - id: returns
        title: The program returns to BASIC
        kind: returns
        frames: 10
    hints:
      - >-
        Two things change: the table gets a sixth line of 8 bytes, and `wall` must not stop after
        row 9.
      - check: sixth
        text: >-
          `wall` ends when `brow` reaches 10. With six rows, rows 5 to 10, it ends at 11:
          `cmp #11`.
      - check: light-blue
        text: 'Light blue is colour 14: `.byte 14, 14, 14, 14, 14, 14, 14, 14` after the cyan row.'

  make:
    starter: smash.asm
    solution: smash-solution.asm
    library: [cell.asm, plot.asm, field.asm, ball.asm]
    stop: frames
    frames: 140
    checks:
      - id: wall
        title: The wall is drawn, 36 bricks
        kind: memory
        range: $c023
        equals: 36
        after: 5
      - id: first
        title: The first hit takes the whole brick, columns 20 to 23 of row 9
        kind: memory
        range: $057c-$057f
        equals: $20
        after: 20
      - id: counted
        title: left is 35 then
        kind: memory
        range: $c023
        equals: 35
        after: 20
      - id: second
        title: The second hit takes columns 24 to 27
        kind: memory
        range: $0580-$0583
        equals: $20
      - id: end
        title: left is 34 after 140 frames
        kind: memory
        range: $c023
        equals: 34
      - id: neighbours
        title: The bricks next to them are whole
        kind: memory
        range: $0578-$057b
        equals: $a0
      - id: neighbours-right
        title: Columns 28 to 31 too
        kind: memory
        range: $0584-$0587
        equals: $a0
    hints:
      - >-
        A brick starts at column 4, 8, 12 and so on: a multiple of 4. The ball's column with its
        two lowest bits cleared is the first column of the brick it is in.
      - check: first
        text: >-
          `lda col`, `and #%11111100`, `tax`: X is the brick's first column. `plot` keeps A, X and
          Y, so after the first `jsr plot` it takes only `inx` and `jsr plot`, three times more.
      - check: counted
        text: '`dec left` once per brick, in `smash`.'

quiz:
  recall:
    - id: table-read
      question: >-
        `map` is a table of bytes and X is 3. Which instruction loads the byte at `map` + 3 into
        A?
      answer: ['lda map,x']
    - id: and-mask
      question: 'What is `%00010111` after `and #%11111100`? Answer in binary.'
      answer: '%00010100'
      notation: binary
    - id: forty
      question: How many bytes does a table with 5 rows of 8 bricks need?
      answer: 40

review:
  - id: brick-start
    question: The ball is in column 22. In which column does its brick start?
    answer: 20
  - id: mask
    question: Which mask clears the two lowest bits of a number?
    choices: ['%11111100', '%00000011', '%11110000']
    answer: '%11111100'
  - id: zero-byte
    question: What does a 0 in `map` mean?
    choices: [no brick there, a black brick, the end of the table]
    answer: no brick there
  - id: brick-number
    question: >-
      Bricks are numbered row by row from 0, 8 per row. Which number has the first brick of the
      third row?
    answer: 16
  - id: left-zero
    question: What does it mean when `left` reaches 0?
    choices: [the wall is gone, the ball is lost, the table is empty]
    answer: the wall is gone
---

## Recall

From lessons 2.5 and 3.4.

## Learn

### A level is a table

One row of bricks was a loop. A wall with rows in different colours and with gaps needs data: a
table that says, brick by brick, what is there. A new level is then a new table, and the code
stays the same.

```
map: .byte 2,2,2,2,2,2,2,2
     .byte 8,8,8,0,0,8,8,8
     ...
```

One byte per brick, row by row, 8 bricks per row: 0 means no brick, any other number is the
brick's colour.

### Bricks four cells wide

A brick is 4 cells wide and 1 high. The wall leaves three empty columns at each side wall, so the
8 bricks of a row start at columns 4, 8, 12 … 32, and the rows are rows 5 to 9.

### Drawing the wall

`wall` walks through the table with three counters: `bnum`, the number of the byte in the table
(0 to 39), and where that brick goes on the screen, `bcol` and `brow`.

```
wone: ldx bnum
      lda map,x  ; this brick's byte
      beq wskip  ; 0: no brick
      sta $02    ; its colour
      jsr brick
      inc left
wskip: inc bnum
```

After each brick, `bcol` goes 4 columns on. At column 36 the row is full: `brow` goes one row down
and `bcol` starts at 4 again. `bnum` just counts on, because the table lists the rows one after
the other. `brick` draws 4 solid blocks with `plot`, and `left` counts the bricks drawn.

### Which brick was hit?

The bricks start at multiples of 4, so the brick under the ball starts at the ball's column with
its two lowest bits cleared:

```
lda col
and #%11111100
```

Column 22 is `%00010110`; the mask leaves `%00010100`, 20. That is why the wall starts at column 4
and not at column 1: the mask is one instruction, and a wall that started at column 1 would need a
subtraction and an addition round it.

### When is the wall gone?

`left` holds the number of bricks. Each brick that goes takes 1 off, and when `left` is 0 the
level is done. The program never has to search the screen for bricks.

## Predict

Read the program and its table.

## Run

Press **Assemble & run**: the wall appears, five rows in five colours, with a gap in the orange
row and two in the green row.

Put a breakpoint on `jsr brick` (line 26) and press **Assemble & run**. The C64 stops before it
draws the first brick: X is `$00`, the brick's number, and A is `$02`, its colour. Press ▶ a few
times and watch X. Type `x = $0d` into **Stop at breakpoints only when**, under the C64's buttons,
and press **Assemble & run**: the C64 stops at brick 13, the first one after the gap in the second
row. Bricks 11 and 12 never get to this line. Empty the field again.

## Modify

Add a sixth row of bricks, light blue (colour 14), on row 10.

## Make

The ball flies into the wall. `smash` should take away the brick it hits, but it rubs out only
the one cell the ball is in, and `left` stays at 36. Make `smash` rub out all 4 cells of the brick
and count `left` down.
