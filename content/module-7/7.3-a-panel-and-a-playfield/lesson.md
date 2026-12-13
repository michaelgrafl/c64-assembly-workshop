---
title: A panel and a playfield

predictions:
  - id: ticks
    question: >-
      The run lasts 60 frames. How often does `tick` run, counted at its first instruction?
    answer: 59
    measure: { kind: executions, label: tick }
    explain: >-
      Once per frame, from the interrupt at line 251. The first frame was partly over when the
      program started, so it is 59 and not 60.
  - id: handler
    question: And the handler itself, counted at `frame`?
    answer: 118
    measure: { kind: executions, label: frame }
    explain: Twice per frame, at line 74 and at line 251.

exercises:
  run:
    starter: panel.asm
    library: [plot.asm, court.asm]
    stop: frames
    frames: 60
    checks:
      - id: panel
        title: The screen at line 60, in the panel, is black
        kind: picture
        line: 60
        where: screen
        equals: 0
      - id: panel-end
        title: It is still black at line 73
        kind: picture
        line: 73
        where: screen
        equals: 0
      - id: field
        title: The screen at line 150, in the playfield, is blue
        kind: picture
        line: 150
        where: screen
        equals: 6
      - id: words
        title: The panel says BOUNCES 00
        kind: memory
        range: $0429-$0432
        equals: [2, 15, 21, 14, 3, 5, 19, $20, $30, $30]
      - id: moves
        title: The ball moves 4 pixels right and 4 down per frame
        kind: sprite-moves
        sprite: 0
        dx: 4
        dy: 4
        every: 3-18
      - id: inside
        title: It stays between the walls
        kind: sprite
        sprite: 0
        x: 32-328
        y: 82-234
        every: 2-60

  modify:
    solution: colours.asm
    library: [plot.asm, court.asm]
    stop: frames
    frames: 30
    checks:
      - id: panel
        title: The screen at line 60, in the panel, is dark grey
        kind: picture
        line: 60
        where: screen
        equals: 11
      - id: field
        title: The screen at line 150, in the playfield, is black
        kind: picture
        line: 150
        where: screen
        equals: 0
      - id: field-low
        title: It is still black at line 240
        kind: picture
        line: 240
        where: screen
        equals: 0
      - id: moves
        title: The ball still moves 4 pixels right and 4 down per frame
        kind: sprite-moves
        sprite: 0
        dx: 4
        dy: 4
        every: 3-18
    hints:
      - >-
        Two numbers change, both in the handler `frame`: the colour stored at line 74 and the
        colour stored at line 251.
      - check: panel
        text: >-
          The panel is at the top of the picture, but its colour is stored at the bottom, at
          line 251: it counts for the top of the next frame. Dark grey is 11.
      - check: field
        text: >-
          The playfield's colour is the one stored at line 74: 0 for black.

  make:
    starter: bounces.asm
    solution: bounces-solution.asm
    library: [plot.asm, court.asm]
    stop: frames
    frames: 295
    checks:
      - id: zero
        title: The panel shows 00 at first
        kind: memory
        range: $0431-$0432
        equals: [$30, $30]
        after: 5
      - id: one
        title: After the first bounce, at the bottom wall, it shows 01
        kind: memory
        range: $0431-$0432
        equals: [$30, $31]
        after: 30
      - id: two
        title: After the second, at the right wall, 02
        kind: memory
        range: $0431-$0432
        equals: [$30, $32]
        after: 50
      - id: nine
        title: After nine bounces, 09
        kind: memory
        range: $0431-$0432
        equals: [$30, $39]
        after: 230
      - id: ten
        title: After ten, 10
        kind: memory
        range: $0431-$0432
        equals: [$31, $30]
        after: 256
      - id: twelve
        title: After 295 frames, 12
        kind: memory
        range: $0431-$0432
        equals: [$31, $32]
        after: 295
      - id: decimal
        title: hits holds $12, the count in decimal
        kind: memory
        range: $c020
        equals: $12
        after: 295
      - id: panel
        title: The panel is still black and the playfield blue
        kind: picture
        line: 60
        where: screen
        equals: 0
        after: 100
      - id: field
        title: The screen at line 150 is blue
        kind: picture
        line: 150
        where: screen
        equals: 6
        after: 100
      - id: moves
        title: The ball still moves once per frame
        kind: sprite-moves
        sprite: 0
        dx: 4
        dy: 4
        every: 3-18
    hints:
      - >-
        Three places. A subroutine that adds 1 to `hits`, called where the ball turns round
        (`turnx` and `turny`). A subroutine that shows `hits` as two digits, called from
        `tick`.
      - check: zero
        text: >-
          The tens are the high 4 bits of `hits`: `lda hits`, four times `lsr`, `ora #$30`,
          `sta $0431`. The ones are the low 4 bits: `lda hits`, `and #%00001111`, `ora #$30`,
          `sta $0432`. Call this from `tick`, so the digits are there in every frame.
      - check: one
        text: >-
          Call your counting subroutine at the end of `turny` and of `turnx`, after the last
          `sta`, before the `rts`.
      - check: ten
        text: >-
          In decimal mode `$09` + 1 is `$10` (lesson 3.6): `sed`, `clc`, `lda hits`, `adc #1`,
          `sta hits`, `cld`. Without `sed` the panel shows 0 and a colon after 09.
      - check: decimal
        text: >-
          Do not forget `cld` after the add: the handler's other sums, the ball's, must be
          binary.

quiz:
  recall:
    - id: ack
      question: Which address does a raster interrupt's handler write 1 to, to tell the VIC-II "seen"?
      answer: $d019
    - id: decimal
      question: 'In decimal mode: `clc`, `lda #$09`, `adc #1`. What is in A? Answer in hex.'
      answer: $10
      notation: hex
    - id: window
      question: Which raster line is the first line of the screen's top row of characters?
      answer: 51

review:
  - id: row-three
    question: Which raster line is the first line of row 3 of the screen?
    answer: 75
  - id: once
    question: >-
      A game's handler runs at lines 74 and 251 of every frame. At how many of the two should it
      move the ball?
    answer: 1
  - id: next-frame
    question: >-
      A colour stored in `$D021` at line 251, below the screen, shows in which part of the
      picture?
    choices:
      - At the top of the next frame
      - At the bottom of this frame
      - Nowhere
    answer: At the top of the next frame
  - id: cld
    question: Which instruction switches decimal mode off again?
    answer: cld
  - id: main
    question: >-
      The game runs in the interrupt. What does the main program do after the setup, in this
      lesson?
    choices:
      - It loops for ever and does nothing
      - It returns to BASIC
      - It waits for line 250
    answer: It loops for ever and does nothing
---

## Recall

From lessons 7.2, 3.6 and 5.1.

## Learn

### The project

The module project is the third piece of the game: a screen in two parts. At the top a **panel**
of three rows for the score, below it the playfield with the ball of lesson 6.4. The two parts
have different screen colours, with a raster split between them, and the game itself moves into
the interrupt.

### Where the split is

Row 0 of the screen starts at raster line 51, and each row is 8 lines. Rows 0 to 2, the panel,
are lines 51 to 74. Row 3 starts at line 75: there `court` draws the playfield's top wall.

| Rows    | Lines      | What                        |
| ------- | ---------- | --------------------------- |
| 0 to 2  | 51 to 74   | the panel                   |
| 3       | 75 to 82   | the top wall                |
| 4 to 23 | 83 to 242  | the playfield               |
| 24      | 243 to 250 | the bottom wall             |
|         | 251 on     | the border under the screen |

The handler runs twice per frame. At line 74 it stores the playfield's colour in `$D021`. The
store comes at the end of that line, and the next line is the top wall, solid blocks that hide
the screen colour: nobody sees exactly where the colour changes. At line 251 the beam is in the
border, so the handler stores the panel's colour there, ready for the top of the next frame.

With the panel in rows 0 to 2, the ball turns round at Y 82 at the top, 24 pixels lower than in
lesson 6.4.

### The frame's work in the interrupt

In module 5 the main loop waited for line 250 and then did the frame's work. A raster interrupt
at line 251 comes once per frame as well, without any waiting: the handler calls `tick`, and
`tick` does the frame's work. The beam is below the screen then, so moving the sprite does not
tear it.

Only one of the two interrupts calls `tick`. Called from both, the ball would move twice per
frame.

The main program has nothing left to do. It ends in a loop that does nothing:

```
stay:   jmp stay
```

A game can use that loop for slow work that need not finish within a frame.

### Take care with what the handler shares

An interrupt can come between any two instructions of the main program. If both use the same
memory, the handler can change it halfway through a calculation of the main program. `plot`
keeps its place in `$FB` to `$FD`: a handler that calls `plot` while the main program is inside
`plot` breaks it. Here the main program does nothing after the setup, and the setup runs with
`sei`, so nothing is shared.

Decimal mode needs care too. The CPU does not clear D when it takes an interrupt: a handler that
interrupts a program in decimal mode starts in decimal mode. And a `sed` in the handler stays on
for the rest of the handler, where the ball's sums must be binary: put `cld` right after the
decimal add. The interrupted program is safe either way, because `rti` gives it back its own
flags, D included.

## Predict

Read the program. The setup is long; the new part is the handler `frame` and the subroutine
`tick`.

## Run

Press **Assemble & run**: the panel says BOUNCES 00 on black, and under it the ball flies in a
blue playfield.

Open the **Raster** tab. The list shows two interrupts, on lines 74 and 251, with the store to
`$D021` each one makes. The frame budget says how many of the frame's 19 656 cycles your code
used: the handler's work is a small part of the frame, the rest is the `stay` loop.

Put a breakpoint on `jsr tick` (line 77) and press **Assemble & run**: the C64 stops once per
frame, in the interrupt at line 251. Press **Step** to go into `tick`, then **Out** to finish it:
the ball has moved 4 pixels. Remove the breakpoint and press ▶.

## Modify

Change the two colours: the panel dark grey (11), the playfield black (0).

## Make

The module project: the panel counts the bounces. Each time the ball turns round at a wall, add 1
to `hits`, in decimal, and show `hits` as two digits after BOUNCES, at `$0431` and `$0432` (row 1,
columns 9 and 10; the starter has made them white).

Write two subroutines, one that counts and one that shows the digits, and call them from the
right places.
