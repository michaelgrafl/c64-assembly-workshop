---
title: Hitting a brick

predictions:
  - id: hits
    question: >-
      The run lasts 130 frames. How many bricks does the ball hit, counted at the line
      `lda $d01f`?
    answer: 3
    measure: { kind: executions, line: 55 }
    explain: >-
      The ball needs 10 frames up to the bricks, 27 down to the bottom wall and 27 up again: it
      is at the bricks in frames 12, 66 and 120.
  - id: touch
    question: What is in `touch` (`$C018`) at the end?
    answer: 1
    measure: { kind: memory, address: $c018 }
    explain: >-
      Bit 0 of `$D01F` is sprite 0: the VIC-II drew pixels of the ball over pixels of a brick.
  - id: looks
    question: How many times does `jsr look` run in the 130 frames?
    answer: 128
    measure: { kind: executions, line: 52 }
    explain: >-
      Once per frame, from frame 3 on: drawing the playfield and the bricks takes the first two
      frames. The program asks the screen in every frame, hit or not.

exercises:
  run:
    starter: hit.asm
    library: [cell.asm, plot.asm, field.asm, ball.asm]
    stop: frames
    frames: 130
    checks:
      - id: bricks
        title: Row 16 has bricks from column 4 to column 35
        kind: memory
        range: $0684-$06a3
        equals: $a0
        after: 3
      - id: red
        title: They are red
        kind: ink
        range: $0684-$06a3
        equals: 2
        after: 3
      - id: first
        title: The ball rubs out the brick in column 22
        kind: memory
        range: $0696
        equals: $20
        by: 10-14
      - id: turns
        title: Then it flies down, 2 pixels per frame
        kind: sprite-moves
        sprite: 0
        dx: 2
        dy: 2
        every: 14-38
      - id: three
        title: After 130 frames, 29 bricks are left
        kind: count
        range: $0684-$06a3
        values: $a0
        min: 29
        max: 29
      - id: gone
        title: The brick in column 28 is gone too
        kind: memory
        range: $069c
        equals: $20
      - id: below
        title: The ball stays below the bricks
        kind: sprite
        sprite: 0
        y: 180-234
        every: 2-130

  modify:
    solution: hit-count.asm
    library: [cell.asm, plot.asm, field.asm, ball.asm]
    stop: frames
    frames: 130
    checks:
      - id: zero
        title: hits is 0 before the first brick
        kind: memory
        range: $c019
        equals: 0
        after: 8
      - id: one
        title: It is 1 after the first brick
        kind: memory
        range: $c019
        equals: 1
        after: 20
      - id: three
        title: It is 3 after 130 frames
        kind: memory
        range: $c019
        equals: 3
      - id: gone
        title: The bricks still disappear
        kind: count
        range: $0684-$06a3
        values: $a0
        min: 29
        max: 29
    hints:
      - >-
        Name the byte at the top: `hits = $c019`. Set it to 0 before the loop and add 1 where the
        program rubs out a brick.
      - check: zero
        text: >-
          `$C019` holds whatever the last program left there. Store 0 in `hits` before the loop
          starts.
      - check: one
        text: >-
          `inc hits` adds 1. Put it between `cmp #$20` / `beq loop` and `jmp loop`, where the
          program only gets when the cell is not empty.

  make:
    starter: hard.asm
    solution: hard-solution.asm
    library: [cell.asm, plot.asm, field.asm, ball.asm]
    stop: frames
    frames: 130
    checks:
      - id: drawn
        title: Columns 20 to 27 of row 16 start as hard bricks
        kind: memory
        range: $0694-$069b
        equals: $66
        after: 3
      - id: hard
        title: The hard brick in column 22 becomes a solid block
        kind: memory
        range: $0696
        equals: $a0
        after: 20
      - id: hard-red
        title: It is red
        kind: memory
        range: $da96
        equals: 2
        after: 20
      - id: others
        title: The other hard bricks stay as they are
        kind: count
        range: $0694-$069b
        values: $66
        min: 7
        max: 7
      - id: soft
        title: The red bricks in columns 28 and 35 are rubbed out
        kind: memory
        range: $069c
        equals: $20
      - id: soft-35
        title: Column 35 is empty
        kind: memory
        range: $06a3
        equals: $20
      - id: turns
        title: The ball turns round at the hard brick
        kind: sprite-moves
        sprite: 0
        dx: 2
        dy: 2
        every: 14-38
    hints:
      - >-
        `look` leaves the cell's screen code in A. A space is `$20`, a red brick `$A0`, a hard
        brick `$66`: one more `cmp` tells them apart.
      - check: hard
        text: >-
          After `cmp #$20` / `beq loop`, add `cmp #$66` and `beq hard`. At `hard`, draw a red
          solid block in the cell: colour 2 in `$02`, `$A0` in A, `col` in X, `row` in Y, and
          `jsr plot`.
      - check: turns
        text: The ball turns round at a hard brick too. `jsr turny`, then `jmp loop`.
      - diagnostic: duplicate-symbol
        text: >-
          The program already has a label `soft`, and the files it includes have their own
          labels. Pick another name.

introduces:
  addresses: [$d01f]

quiz:
  recall:
    - id: pointer-store
      question: >-
        `$FB` and `$FC` hold `$00` and `$04`, and Y is 5. Which address does `sta ($fb),y` store
        to? Answer in hex.
      answer: $0405
      notation: hex
    - id: row-16
      question: 'Row 16 of the screen starts at `$0400` + 16 × 40. Answer in hex.'
      answer: $0680
      notation: hex
    - id: space
      question: What is the screen code of a space? Answer in hex.
      answer: $20
      notation: hex

review:
  - id: read-cell
    question: Write the instruction that reads the cell `$FB`/`$FC` points to, plus Y.
    answer: ['lda ($fb),y', 'lda ($FB),y']
  - id: d01f-bit
    question: Which bit of `$D01F` belongs to sprite 0?
    answer: 0
  - id: d01f-read
    question: What happens to `$D01F` when a program reads it?
    choices: [it is cleared, nothing, the sprites are switched off]
    answer: it is cleared
  - id: why-cell
    question: Which of these does `$D01F` tell the program?
    choices:
      - that a sprite touched some character
      - which cell the sprite touched
      - which character the sprite touched
    answer: that a sprite touched some character
  - id: hard-code
    question: >-
      `look` returns `$66` in A. What did the ball hit in the Make program?
    choices: [a hard brick, a red brick, nothing]
    answer: a hard brick
---

## Recall

From lessons 2.1, 4.3 and 4.4.

## Learn

### Reading a cell

The screen is memory, so a program can read it as well as write it. To know what is under the
ball, read the screen at the ball's cell. `plot` in lesson 4.5 wrote there with `sta ($fb),y`;
reading is `lda ($fb),y`, with the same pointer:

```
look: ldy row
      lda rowlo,y ; point $FB/$FC
      sta $fb     ; to the row
      lda rowhi,y
      sta $fc
      ldy col
      lda ($fb),y ; the cell
      rts
```

`cell` and `look` are in `cell.asm` from now on. After `jsr cell` and `jsr look`, A holds the
screen code under the middle of the ball: `$20` if there is nothing, anything else if there is.

### A hit

```
jsr cell
jsr look
cmp #$20
beq loop  ; a space: nothing
```

When the cell is not a space, the program rubs it out with `plot` and turns the ball round with
`jsr turny`. `turny` is the end of `bouncey` in `ball.asm`: it makes `dy` 0 − `dy` and returns.

The ball moves 2 pixels per frame and a cell is 8 pixels high, so the middle of the ball cannot
jump over a row of bricks: it is in every row for 4 frames.

### The screen is the map

The program keeps no list of the bricks. The screen holds them: a brick is there as long as its
cell is not a space. And the screen code says what it is. In the Make exercise, `$A0` is a red
brick and `$66`, a chequered block, is a hard one.

### What about the collision registers?

The VIC-II has a register for this: `$D01F`. While it draws the picture, it sets bit n whenever a
pixel of sprite n lands on a pixel of a character. The bit stays set until the program reads the
register, and reading clears the whole register. (`$D01E` does the same for sprites that touch
each other.)

The Run program reads it at each hit and keeps the value in `touch`. This course does not use it
for the game, for three reasons:

- It says that the ball touched something. It does not say what, or where: the program would have
  to work out the cell anyway, to know which brick to rub out.
- It is late. The VIC-II sets the bit while the beam draws the ball, so the register knows about
  a position only after the frame that showed it. `look` can ask about a position before the ball
  is drawn there.
- It remembers. A bit that nobody read stays set, also when the ball has long moved away.

Reading the cell has none of these problems, and it also works for things that are not sprites.

## Predict

Read the program. The ball starts at X 176, Y 200 and flies up and to the right, 2 pixels per
frame each way. The bricks are on row 16.

## Run

Press **Assemble & run**: the ball flies up into the row of bricks, a brick disappears and the
ball turns round. It bounces between the bricks and the bottom wall and takes a brick each time.

Put a breakpoint on `lda $d01f` (line 55) and press **Assemble & run**. The C64 stops at the first
hit. Type `$C016` into the address field above the memory view: `col` is `$16` (22) and `row` is
`$10` (16). Press **Step** twice: `touch`, at `$C018`, becomes `$01`. Remove the breakpoint and
press ▶.

## Modify

Count the bricks the ball has hit, in a byte named `hits` at `$C019`. It starts at 0.

## Make

Columns 20 to 27 of the row are hard bricks now: chequered blocks, screen code `$66`, in grey. A
hard brick needs two hits. The first hit turns it into a red brick (`$A0`, colour 2) and the ball
turns round; after that it is a red brick like the others. The program rubs out everything it
hits: change it.
