---
title: plot and a playfield

predictions:
  - id: y-end
    question: What is Y when the program returns?
    answer: 24
    measure: { kind: register, register: y }
    explain: >-
      `plot` uses Y for the column while it works, but keeps the row in `$FD` and loads it back
      before its `rts`. So Y is still the 24 of `ldy #24`.
  - id: calls
    question: How many times does the first line of `plot`, `pha`, run?
    answer: 4
    measure: { kind: executions, label: plot }
    explain: Once per `jsr plot`, one for each corner.
  - id: pointer
    question: What is in `$FB` when the program returns?
    answer: $C0
    measure: { kind: memory, address: $fb }
    explain: >-
      The last call drew in row 24, so `$FB`/`$FC` point to the start of row 24, `$07C0`.

exercises:
  run:
    starter: corners.asm
    checks:
      - id: corners
        title: There are 4 balls on the screen
        kind: count
        range: $0400-$07e7
        values: $51
        min: 4
        max: 4
      - id: top-left
        title: The top left corner holds a ball
        kind: memory
        range: $0400
        equals: $51
      - id: top-right
        title: The top right corner holds a ball
        kind: memory
        range: $0427
        equals: $51
      - id: bottom-left
        title: The bottom left corner holds a ball
        kind: memory
        range: $07c0
        equals: $51
      - id: bottom-right
        title: The bottom right corner holds a ball
        kind: memory
        range: $07e7
        equals: $51
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: corners-colour.asm
    checks:
      - id: balls
        title: The four corners hold balls
        kind: count
        range: $0400-$07e7
        values: $51
        min: 4
        max: 4
      - id: white-top
        title: The top left corner is white
        kind: memory
        range: $d800
        equals: 1
      - id: white-top-right
        title: The top right corner is white
        kind: memory
        range: $d827
        equals: 1
      - id: white-bottom
        title: The bottom left corner is white
        kind: memory
        range: $dbc0
        equals: 1
      - id: white-bottom-right
        title: The bottom right corner is white
        kind: memory
        range: $dbe7
        equals: 1
      - id: y-kept
        title: plot gives Y back
        kind: register
        register: y
        equals: 24
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Two parts. In the main program, put the colour into `$02` before the first call: `lda #1`,
        `sta $02`. In `plot`, after the character is stored: keep A with `pha`, add `$D4` to `$FC`
        as in lesson 4.4, `lda $02`, store it with `sta ($fb),y`, and get the character back with
        `pla`, all before `ldy $fd`.
      - check: white-top
        text: >-
          Put a breakpoint on the second `sta ($fb),y` in `plot` and press **Assemble & run**. The
          note should name `$D800` the first time, with A = `$01`. If it names `$0400`, the `$D4`
          was not added to `$FC`.
      - check: y-kept
        text: >-
          `ldy $fd` must stay the last thing before `rts`: everything that uses Y as the column
          comes before it.
      - check: balls
        text: >-
          If balls turn up in the wrong places, A no longer held the character for a later call:
          every `pha` in `plot` needs its `pla` before `rts`.

  make:
    starter: playfield.asm
    solution: playfield-solution.asm
    checks:
      - id: top
        title: Row 0 is a row of solid blocks
        kind: memory
        range: $0400-$0427
        equals: $a0
      - id: bottom
        title: Row 24 is a row of solid blocks
        kind: memory
        range: $07c0-$07e7
        equals: $a0
      - id: side-top
        title: Columns 39 and 0 hold blocks in rows 1 and 2
        kind: memory
        range: $044f-$0450
        equals: $a0
      - id: side-middle
        title: Columns 39 and 0 hold blocks in rows 11 and 12
        kind: memory
        range: $05df-$05e0
        equals: $a0
      - id: side-bottom
        title: Columns 39 and 0 hold blocks in rows 22 and 23
        kind: memory
        range: $0797-$0798
        equals: $a0
      - id: frame
        title: There are 126 blocks on the screen, the frame and nothing else
        kind: count
        range: $0400-$07e7
        values: $a0
        min: 126
        max: 126
      - id: inside
        title: Everything inside the frame is cleared
        kind: count
        range: $0400-$07e7
        values: $20
        min: 874
        max: 874
      - id: grey-top
        title: Row 0 is light grey
        kind: memory
        range: $d800-$d827
        equals: 15
      - id: grey-bottom
        title: Row 24 is light grey
        kind: memory
        range: $dbc0-$dbe7
        equals: 15
      - id: grey-side
        title: The sides are light grey
        kind: memory
        range: $d9df-$d9e0
        equals: 15
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Four parts: `jsr clear`; the colour, 15, into `$02`; one loop with X from 0 to 39 that
        plots a block in row 0 and one in row 24; one loop with Y from 1 to 23 that plots a block
        in column 0 and one in column 39. Because `plot` gives A, X and Y back, A can hold the
        block for every call, and the loop counter survives.
      - check: inside
        text: >-
          Call `clear` first, before anything is drawn: it fills every cell with a space, the
          frame too.
      - check: side-middle
        text: >-
          The side loop counts rows: Y is the row, and for each row X is first 0, then 39. Set a
          breakpoint on `iny` and type `y = 12` into **Stop at breakpoints only when**: row 12
          should have both its blocks then.
      - check: frame
        text: >-
          126 blocks: 40 + 40 for the rows and 23 + 23 for the sides. More than that, and a loop
          runs too far (the side loop must stop before row 24: `cpy #24`).
      - check: grey-top
        text: >-
          The colour must be in `$02` before the first `jsr plot`. Light grey is 15.

quiz:
  recall:
    - id: pha-pla
      question: >-
        A subroutine pushes A with `pha`. What must happen before its `rts`?
      choices: [a pla, nothing]
      answer: a pla
    - id: rowhi
      question: Entry 24 of `rowhi`, the table of lesson 4.4, is `>$07C0`. What is that?
      answer: $07

review:
  - id: plot-in
    question: Which register holds the row when you call `plot`?
    choices: [Y, X, A]
    answer: Y
  - id: plot-col
    question: Which register holds the column when you call `plot`?
    choices: [X, Y, A]
    answer: X
  - id: plot-colour
    question: In which address does `plot` find the colour?
    answer: $02
  - id: plot-keeps
    question: After `jsr plot`, which registers still hold what they held before?
    choices: ['A, X and Y', only X, none]
    answer: A, X and Y
  - id: frame-count
    question: >-
      A frame around the whole screen: rows 0 and 24, and columns 0 and 39 of rows 1 to 23. How many
      cells is that?
    answer: 126
  - id: sty-keep
    question: Write the instruction that keeps Y in `$FD`.
    answer: sty $fd
---

## Recall

From lessons 4.2 and 4.4.

## Learn

### One routine for every character

A wall, a paddle, a ball: in the next lessons each of them is drawn with characters, every one in
some row and column. `plot` puts a character there:

```
; plot: put a character on
; the screen
; in:  A = the screen code
;      X = the column (0-39)
;      Y = the row (0-24)
; out: A, X and Y as they were
; changes: $FB, $FC, $FD,
;          the flags
```

Inside, it is the program of lesson 4.4: point `$FB`/`$FC` to row Y with the tables, then store
through the pointer with the column in Y.

### Giving the registers back

`plot` needs Y for the column, but the caller gave it the row in Y. `plot` changes Y, so it keeps
the row in `$FD` with `sty $fd` and loads it back with `ldy $fd` just before its `rts`. A is kept on
the stack with `pha` and `pla` (lesson 4.2). X is only read.

That makes `plot` easy to call. A loop can keep its counter in X or Y, and A can hold the same
character for many calls:

```
     lda #$a0    ; a solid block
     ldx #0
top: ldy #0
     jsr plot    ; row 0, column X
     inx         ; still the column
     cpx #40
     bne top
```

### A colour as well

`plot` has three registers to work with, and a colour is a fourth value. So the colour goes into
a byte of zero page, `$02`, which BASIC and the KERNAL leave alone like `$FB`–`$FE`
([C64-Wiki, Zeropage](https://www.c64-wiki.com/wiki/Zeropage)). Set it once, and every `plot` after
that uses it.

### Clearing the screen

`clear` fills all 1000 cells with spaces. A loop with X reaches 256 cells, so each pass stores into
four places: `$0400`, `$0500` and `$0600` + X cover the first 768 cells, and `$06E8` + X the last
256, up to `$07E7`. The two parts overlap a little, which does no harm. X runs from 0 round to 0
again: after `$FF`, `inx` gives 0 and sets Z (lesson 2.5).

## Predict

Read the program. Each call of `plot` changes only the register the main program sets before it.

## Run

Press **Assemble & run**: a ball appears in each corner of the screen.

Press **❚▶ Step** (Assemble & step) and **Step** three times, to the first `jsr plot` on line 7.
Press **Over**: the ball appears in the top left corner, and A, X and Y are as before. Keep pressing
**Over**: on `ldx` and `ldy` it is one step, on each `jsr plot` one whole call, and the corners
fill one by one.

Press **❚▶ Step** again, step to the first `jsr plot` and press **Over**, then **Step** to the
second `jsr plot` on line 9. This time press **Step**, into `plot`. Open the **Stack** tab: on top
are `$1D` and `$08`, the return address `$081D`. Step over `pha`: the character, `$51`, is on top of
them. Step on through `plot` and watch Y: `tay` turns it into the column, `$27`, and `ldy $fd` makes
it the row, `$00`, again before `rts`.

## Modify

Give `plot` a colour: it takes the colour from `$02` and stores it in colour RAM, as in lesson 4.4.
Then make the four balls white (1).

## Make

The module project: the playfield of the games to come. Clear the screen, then draw a frame of
light grey (15) solid blocks around its edge with `plot`: all of row 0 and row 24, and column 0 and
column 39 of the rows in between. `clear`, `plot` and the tables are in the program already; write
the main program.
