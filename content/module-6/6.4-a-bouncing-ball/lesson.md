---
title: A bouncing ball

predictions:
  - id: turns
    question: The run lasts 200 frames, four seconds. How many times does the ball turn round?
    answer: 2
    measure: { kind: executions, label: turnx }
    explain: >-
      From X 280 the ball reaches the right wall, X 328, in 24 frames and turns. Back to the left
      wall, X 32, is 148 frames more, and it turns again. The next turn would be at the right wall,
      after frame 300.
  - id: dx
    question: What is in `dx` (`$C013`) at the end?
    answer: 2
    measure: { kind: memory, address: $c013 }
    explain: >-
      Two turns: 2 became −2 (`$FE`) at the right wall, and −2 became 2 again at the left wall.
  - id: bouncex
    question: How many times does `jsr bouncex` run in the 200 frames?
    answer: 199
    measure: { kind: executions, line: 36 }
    explain: >-
      Once per frame. The first frame goes on drawing the playfield before the loop starts, so the
      loop's first pass is in frame 2: frames 2 to 200 are 199 passes.

exercises:
  run:
    starter: sides.asm
    library: [plot.asm, field.asm]
    stop: frames
    frames: 200
    checks:
      - id: field
        title: The playfield is drawn
        kind: memory
        range: $0400-$0427
        equals: $a0
        after: 3
      - id: shown
        title: The ball is sprite 0, white, on
        kind: sprite
        sprite: 0
        on: true
        colour: 1
        data: $2000
        after: 3
      - id: right
        title: It flies 2 pixels right per frame
        kind: sprite-moves
        sprite: 0
        dx: 2
        dy: 0
        every: 3-24
      - id: right-wall
        title: It gets to the right wall, X 328
        kind: sprite
        sprite: 0
        x: 328
        by: 20-30
      - id: left
        title: Then it flies 2 pixels left per frame
        kind: sprite-moves
        sprite: 0
        dx: -2
        dy: 0
        every: 30-170
      - id: left-wall
        title: It gets to the left wall, X 32
        kind: sprite
        sprite: 0
        x: 32
        by: 165-180
      - id: again
        title: Then it flies right again
        kind: sprite-moves
        sprite: 0
        dx: 2
        dy: 0
        every: 178-200
      - id: inside
        title: It stays between the side walls, on row 12
        kind: sprite
        sprite: 0
        x: 32-328
        y: 146
        every: 2-200

  modify:
    solution: sides4.asm
    library: [plot.asm, field.asm]
    stop: frames
    frames: 120
    checks:
      - id: right
        title: The ball flies 4 pixels right per frame
        kind: sprite-moves
        sprite: 0
        dx: 4
        dy: 0
        every: 3-12
      - id: left
        title: Then it flies 4 pixels left per frame
        kind: sprite-moves
        sprite: 0
        dx: -4
        dy: 0
        every: 18-85
      - id: left-wall
        title: It gets to the left wall, X 32
        kind: sprite
        sprite: 0
        x: 32
        by: 80-95
      - id: inside
        title: It stays between the side walls
        kind: sprite
        sprite: 0
        x: 32-328
        every: 2-120
    hints:
      - >-
        Only the velocity changes. `bouncex` turns round whatever the speed: 4 becomes −4 and −4
        becomes 4.
      - check: left
        text: >-
          −4 in two bytes is `$FFFC`. But you only set the start: `dx` = 4 and `dxh` = 0, and
          `turnx` works out −4 by itself.

  make:
    starter: ball.asm
    solution: ball-solution.asm
    library: [plot.asm, field.asm]
    stop: frames
    frames: 200
    checks:
      - id: field
        title: The playfield is drawn
        kind: memory
        range: $0400-$0427
        equals: $a0
        after: 3
      - id: shown
        title: The ball is sprite 0, white, on
        kind: sprite
        sprite: 0
        on: true
        colour: 1
        data: $2000
        after: 3
      - id: inside
        title: The ball stays inside the walls, X 32 to 328 and Y 58 to 234
        kind: sprite
        sprite: 0
        x: 32-328
        y: 58-234
        every: 2-200
      - id: first
        title: First it flies 2 right and 2 down per frame
        kind: sprite-moves
        sprite: 0
        dx: 2
        dy: 2
        every: 3-17
      - id: bottom
        title: It gets to the bottom wall, Y 234
        kind: sprite
        sprite: 0
        y: 234
        by: 15-25
      - id: right-wall
        title: It gets to the right wall, X 328
        kind: sprite
        sprite: 0
        x: 328
        by: 20-30
      - id: up-left
        title: Then it flies 2 left and 2 up per frame
        kind: sprite-moves
        sprite: 0
        dx: -2
        dy: -2
        every: 30-104
      - id: top
        title: It gets to the top wall, Y 58
        kind: sprite
        sprite: 0
        y: 58
        by: 100-112
      - id: down-left
        title: Then it flies 2 left and 2 down per frame
        kind: sprite-moves
        sprite: 0
        dx: -2
        dy: 2
        every: 112-170
      - id: left-wall
        title: It gets to the left wall, X 32
        kind: sprite
        sprite: 0
        x: 32
        by: 165-180
      - id: down-right
        title: Then it flies 2 right and 2 down per frame
        kind: sprite-moves
        sprite: 0
        dx: 2
        dy: 2
        every: 178-193
    hints:
      - >-
        Write `bouncey` like `bouncex`, for Y: turn round when `bally` is 234 or more, or 58 or
        less. Call it in the loop after `jsr bouncex`.
      - check: inside
        text: >-
          Y is one byte, so `bouncey` needs no `ballxh` test: `lda bally`, `cmp #234`, `bcs` to the
          turn; then `cmp #59` and `bcs` past it, as in lesson 6.3.
      - check: up-left
        text: >-
          `dy` is one byte: 0 − `dy` is `sec`, `lda #0`, `sbc dy`, `sta dy`. Put a breakpoint on
          your `sta dy` and press **Assemble & run**: the C64 should stop when the ball reaches the
          bottom wall, with A = `$FE`.
      - check: top
        text: >-
          The top wall is row 1's top: Y = 50 + 8 = 58. The test `cmp #59` with `bcs` past the turn
          turns the ball round at 58 and less.
      - diagnostic: duplicate-symbol
        text: >-
          `bouncex` already uses the labels `right` and `turnx`, and `field.asm` and `plot.asm`
          have their own. Give the labels in `bouncey` new names, such as `turny`.

quiz:
  recall:
    - id: field-inside
      question: The playfield's walls are columns 0 and 39. What is the last column inside it?
      answer: 38
    - id: x-column
      question: Which X puts the ball on column 1 (lesson 6.2)?
      answer: 32
    - id: negate-two
      question: 'What is −2 in two bytes? Answer in hex.'
      answer: $FFFE
      notation: hex

review:
  - id: right-wall
    question: >-
      The ball is 8 pixels wide. At which X is it next to the right wall of the playfield, in
      column 38?
    answer: 328
  - id: bottom-wall
    question: At which Y is the ball next to the bottom wall of the playfield, in row 23?
    answer: 234
  - id: low-328
    question: X 328 is 256 + …?
    answer: 72
  - id: when
    question: When does the program change the sprite's position?
    choices: [right after line 250, while the beam draws the ball, any time]
    answer: right after line 250
  - id: negate-16
    question: '`dx` and `dxh` hold `$FE` and `$FF`. Which way does the ball fly?'
    choices: [2 pixels right per frame, 2 pixels left per frame, 254 pixels right per frame]
    answer: 2 pixels left per frame
---

## Recall

From lessons 4.5, 6.2 and 6.3.

## Learn

### The project

The module project is the second piece of the game: the ball. It is the sprite of lesson 6.1,
flying with a velocity as in lesson 6.3, inside the playfield of lesson 5.4, and it bounces off the
walls. The program does each job in a subroutine of its own, so that Pong can take them over:
`showball` puts the sprite where the ball is, `moveball` adds the velocity, `bouncex` turns round
at the side walls. The ball's position and velocity are in `ballx` (`$C010`) to `dy` (`$C015`), as
in lesson 6.3.

### Where the walls are

`field` draws the walls in rows 0 and 24 and columns 0 and 39. The ball, 8 by 8 pixels in the
sprite's top-left corner, is inside when its top-left pixel is in columns 1 to 38 and rows 1 to 23.
With lesson 6.2's sums:

| Wall   | Ball next to it | X or Y           |
| ------ | --------------- | ---------------- |
| left   | column 1        | X 24 + 8 = 32    |
| right  | column 38       | X 24 + 304 = 328 |
| top    | row 1           | Y 50 + 8 = 58    |
| bottom | row 23          | Y 50 + 184 = 234 |

### Testing a 9-bit X

`bouncex` looks at `ballxh` first. If it is 1, X is 256 or more, so only the right wall can be
near: `cmp #72` with `ballx`, since 256 + 72 = 328, and C set means 328 or more. If it is 0, only
the left wall: `cmp #33`, and C clear means 32 or less.

### Turning round in two bytes

0 − `dx` in two bytes is a 16-bit subtraction, and the borrow links the bytes as in lesson 3.3:

```
sec       ; dx = 0 - dx
lda #0
sbc dx
sta dx
lda #0
sbc dxh
sta dxh
```

`$0002` becomes `$FFFE`, and `$FFFE` becomes `$0002`. The ball starts at X 280 and moves 2 pixels
at a time, so it lands on 328 and 32 exactly. The tests say "or more" and "or less" all the same,
so that a speed that does not land exactly still turns the ball round.

### When to move it

The beam draws the ball while it passes the ball's lines. `wait` comes back at line 250, and
`showball` is the first thing the loop does then. Line 250 is below the playfield: the bottom wall
is row 24, lines 243 to 250, and the ball is never lower than line 242. So the beam has drawn the
whole ball before the program moves it. If a program moved a sprite while the beam was halfway
down it, that frame would show the top of the ball in the old place and the rest in the new one.

## Predict

Read the program. The ball starts at X 280 on row 12 and flies right, 2 pixels per frame.

## Run

Press **Assemble & run**: the playfield appears, and the ball flies to the right wall, back to the
left wall, and so on, forever.

Put a breakpoint on `turnx: sec` (line 79) and press **Assemble & run**. The C64 stops when the
ball has reached the right wall. Type `$C010` into the address field above the memory view:
`ballx` is `$48` (72) and `ballxh` `$01`, so X is 328. `dx` and `dxh` are `$02` and `$00`. Press
**Out**, which runs on to the end of a subroutine and stops after its `jsr`: `bouncex` is done, and
they are `$FE` and `$FF`, −2. Press ▶: the next stop is at the left
wall, with `ballx` `$20` (32) and `ballxh` `$00`. Remove the breakpoint and press ▶.

Open the **Raster** tab: the list says "your code ran on lines 250–252", below the playfield, and
shows the writes to `$D000`, `$D010` and `$D001` on line 250.

## Modify

Make the ball fly twice as fast: 4 pixels per frame. It still turns round at both walls.

## Make

The module project: the ball flies 2 pixels across and 2 down per frame, from X 280, Y 200. Make
it bounce off all four walls: at the top and bottom walls `dy` turns round, as `dx` does at the
sides. Write a subroutine `bouncey` for it, like `bouncex`.
