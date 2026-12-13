---
title: A paddle

predictions:
  - id: paddle-end
    question: What is in `paddle` (`$C000`) after one second, 50 frames?
    answer: 34
    measure: { kind: memory, address: $c000 }
    explain: >-
      The paddle starts at column 1 and moves one column per frame until its left end is at 34.
      Then its right end, 34 + 4 = 38, is next to the wall in column 39, and `beq draw` skips the
      move.
  - id: moves
    question: How many times does `inc paddle` run in that second?
    answer: 33
    measure: { kind: executions, line: 19 }
    explain: From column 1 to column 34 is 33 steps, one per frame.
  - id: wall
    question: >-
      What is in the last cell of row 23, `$07BF` (column 39), at the end? Answer in hex.
    answer: $A0
    measure: { kind: memory, address: $07bf }
    explain: >-
      The wall's block, drawn by `field`. The paddle stops one column short of it, so `drawpad`
      never draws over it or rubs it out.

exercises:
  run:
    starter: slide.asm
    library: [plot.asm, field.asm]
    stop: frames
    frames: 50
    checks:
      - id: field
        title: The playfield is drawn
        kind: memory
        range: $0400-$0427
        equals: $a0
        after: 3
      - id: five
        title: The paddle is five blocks on row 23, never more
        kind: count
        range: $0799-$07be
        values: $a0
        min: 5
        max: 5
        every: 3-50
      - id: slides
        title: It slides one column right per frame
        kind: change
        address: $c000
        amount: 1
        every: 4-30
      - id: stops
        title: It stops with its left end at column 34
        kind: memory
        range: $c000
        equals: 34
        every: 40-50
      - id: wall
        title: The right wall is still there
        kind: memory
        range: $07bf
        equals: $a0
        every: 3-50
      - id: white
        title: The paddle is white
        kind: ink
        range: $0799-$07be
        equals: 1
        after: 50

  modify:
    solution: slide7.asm
    library: [plot.asm, field.asm]
    stop: frames
    frames: 50
    checks:
      - id: seven
        title: The paddle is seven blocks on row 23, never more
        kind: count
        range: $0799-$07be
        values: $a0
        min: 7
        max: 7
        every: 3-50
      - id: stops
        title: It stops with its right end next to the right wall
        kind: memory
        range: $c000
        equals: 32
        every: 40-50
      - id: wall
        title: The right wall is still there
        kind: memory
        range: $07bf
        equals: $a0
        every: 3-50
    hints:
      - >-
        Two changes: `drawpad` draws seven characters instead of five, and the paddle stops two
        columns earlier.
      - check: seven
        text: >-
          Add two more `inx` and `jsr plot` pairs at the end of `drawpad`, before its `rts`.
      - check: wall
        text: >-
          With seven blocks, the right end is `paddle` + 6. It must stop at column 38, so the left
          end stops at 32: `cmp #32`.

  make:
    starter: paddle.asm
    solution: paddle-solution.asm
    library: [plot.asm, field.asm]
    keys: joystick
    stop: frames
    frames: 30
    runs:
      - id: still
        title: With nothing held
        checks:
          - id: field
            title: The playfield is drawn
            kind: memory
            range: $0400-$0427
            equals: $a0
            after: 3
          - id: drawn
            title: The paddle is five blocks on row 23, from column 17
            kind: memory
            range: $07a9-$07ad
            equals: $a0
            after: 3
          - id: stays
            title: The paddle stays where it is
            kind: change
            address: $c000
            amount: 0
            every: 3-30
      - id: left
        title: With the joystick held left for 10 frames
        input:
          - { frames: 5-14, joy2: left }
        checks:
          - id: left-steps
            title: The paddle moves one column left per frame
            kind: change
            address: $c000
            amount: -1
            every: 6-14
          - id: left-stops
            title: It stops when the joystick is let go
            kind: change
            address: $c000
            amount: 0
            every: 16-30
          - id: five
            title: It is five blocks on row 23, never more
            kind: count
            range: $0799-$07be
            values: $a0
            min: 5
            max: 5
            every: 3-30
      - id: right
        title: With the joystick held right for 10 frames
        input:
          - { frames: 5-14, joy2: right }
        checks:
          - id: right-steps
            title: The paddle moves one column right per frame
            kind: change
            address: $c000
            amount: 1
            every: 6-14
      - id: left-wall
        title: With the joystick held left all the time
        input:
          - { frames: 1-, joy2: left }
        checks:
          - id: left-wall-stops
            title: The paddle stops next to the left wall, at column 1
            kind: memory
            range: $c000
            equals: 1
            every: 22-30
          - id: left-wall-kept
            title: The left wall is still there
            kind: memory
            range: $0798
            equals: $a0
            every: 3-30
      - id: right-wall
        title: With the joystick held right all the time
        input:
          - { frames: 1-, joy2: right }
        checks:
          - id: right-wall-stops
            title: The paddle stops next to the right wall, its left end at column 34
            kind: memory
            range: $c000
            equals: 34
            every: 23-30
          - id: right-wall-kept
            title: The right wall is still there
            kind: memory
            range: $07bf
            equals: $a0
            every: 3-30
    hints:
      - >-
        Between rubbing out and drawing: load `paddle` into X, test left and right as in lesson
        5.2, and store X back into `paddle`. The walls are columns 0 and 39, so the left end stops
        at 1 and at 34.
      - check: left-steps
        text: >-
          `lda $dc00`, `and #%00000100`, `bne` past the move, `dex`. Put a breakpoint on your
          `dex`, press **Assemble & run**, click the C64 screen and press ←: the C64 should stop
          there.
      - check: left-wall-stops
        text: >-
          Before `dex`: `cpx #1` and `beq` past it. Column 0 is the wall.
      - check: right-wall-stops
        text: >-
          Before `inx`: `cpx #34` and `beq` past it. The paddle's right end is `paddle` + 4, and it
          must stay left of column 39.
      - check: five
        text: >-
          Rub out with the old `paddle`, store the new value, then draw: `drawpad` reads `paddle`,
          so the store must come between the two calls.

quiz:
  recall:
    - id: right-bit
      question: Which bit of `$DC00` is joystick 2's right?
      answer: 3
    - id: field-rows
      question: The playfield of lesson 4.5 has its bottom wall in which row?
      answer: 24

review:
  - id: right-end
    question: >-
      A paddle of five characters has its left end in column `paddle`. Which column is its right
      end in, for `paddle` = 30?
    answer: 34
  - id: stop-right
    question: >-
      The right wall is column 39 and the paddle is five wide. At which column must its left end
      stop?
    answer: 34
  - id: order
    question: In each frame, what comes first?
    choices: [rub out the paddle, move it, draw it]
    answer: rub out the paddle
  - id: text-lines
    question: Which raster line is the last line of the 25 text rows?
    answer: 250
---

## Recall

From lessons 4.5 and 5.2.

## Learn

### The project

The module project is the first piece of the game: a paddle at the bottom of the playfield that
follows the joystick, 50 times a second, and stops at the walls.

The playfield of lesson 4.5 is a subroutine now, `field`, in the locked file `field.asm`. It
clears the screen and draws the frame. The program includes it after `plot.asm`, because `field`
calls `plot` and `clear`. Their labels are taken: `field`, `ftop` and `fside` in `field.asm`, and
`clear`, `cloop`, `plot`, `rowlo` and `rowhi` in `plot.asm`.

### A paddle is five characters

The paddle is five solid blocks on row 23, just above the bottom wall. `paddle` (`$C000`) holds
the column of its left end, so it covers the columns `paddle` to `paddle` + 4. `drawpad` draws all
five with `plot`:

```
drawpad:
     ldx paddle
     ldy #23
     jsr plot    ; 1
     inx
     jsr plot    ; 2
     ...
```

Because `plot` gives A back, A holds the same character for all five calls: `$A0` to draw the
paddle, `$20` to rub it out.

### Where it may go

The walls are columns 0 and 39. The left end may go down to column 1. The right end, `paddle` + 4,
may go up to column 38, so the left end stops at 34.

### Rub out, move, draw

Each frame the program rubs the paddle out where it is, works out the new `paddle`, and draws it
there. For a moment there is no paddle at all, but nobody sees that: the program starts when the
beam reaches line 250, the last line of the text rows (lesson 5.1), and is done long before the
beam is back at row 23 in the next frame. The picture always shows a whole paddle.

The **Raster** tab shows how long that takes. While the program runs, its frame budget says your
code uses about 830 of 19 656 cycles, most of them in the ten `plot` calls, and the list says it
ran on lines 250–263. Row 23 is lines 235 to 242, so the paddle is drawn again long before the beam
gets there.

## Predict

Read the program. `drawpad` is called twice per frame, once with spaces and once with blocks.

## Run

Press **Assemble & run**: the playfield appears, and the paddle slides from the left wall to the
right wall in under a second and stops there.

Put a breakpoint on `inc paddle` (line 19), press **Assemble & run** and type `$C000` into the
address field above the memory view. Press ▶ a few times: `paddle` goes up by one per frame. Open
the **Raster** tab: the white line across its map is the beam, a few lines below line 250, under
the text rows, while the paddle is being redrawn. (While the C64 is paused, the rest of the map is
the last whole frame.) Go back to **Memory**, then
press **Step** twice, to `jsr drawpad` (line 21): the paddle is rubbed out and gone from row 23. Press
**Over**: the five blocks are back, drawn by one call. Remove the breakpoint and press ▶.

## Modify

Make the paddle seven blocks wide. It must still stop next to the right wall.

## Make

The module project: move the paddle with joystick 2. While the joystick is held left or right, the
paddle moves one column per frame that way, and it stops next to the walls. Click the C64 screen
and use ← and → to try it.
