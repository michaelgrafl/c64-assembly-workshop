---
title: Game states

predictions:
  - id: title-runs
    question: >-
      Nobody presses fire, and the run lasts 30 frames. How often does the code at `title` run?
    answer: 28
    measure: { kind: executions, label: title }
    explain: >-
      Once per frame, from frame 3 on: copying the characters and drawing the title take the
      first two frames. `state` stays 0, so `jmp (jump)` goes to `title` every time.
  - id: play-runs
    question: And the code at `play`?
    answer: 0
    measure: { kind: executions, label: play }
    explain: >-
      Never. Only `title` can change `state` to 1, and it does so when fire is held. No test
      anywhere else has to keep the ball still.
  - id: state
    question: What is in `state` (`$C030`) at the end?
    answer: 0
    measure: { kind: memory, address: $c030 }
    explain: The title.

exercises:
  run:
    starter: states.asm
    library: [bricks.asm, paddle.asm, cell.asm, plot.asm, field.asm, ball.asm]
    keys: joystick
    stop: frames
    frames: 30
    checks:
      - id: title
        title: The title says PRESS FIRE
        kind: text
        at: $05ef
        equals: press fire
      - id: state-0
        title: state is 0
        kind: memory
        range: $c030
        equals: 0
      - id: no-ball
        title: The ball is off
        kind: sprite
        sprite: 0
        on: false
    runs:
      - id: fire
        title: With fire pressed in frames 3 to 5
        frames: 60
        input:
          - { frames: 3-5, joy2: fire }
        checks:
          - id: state-1
            title: state becomes 1
            kind: memory
            range: $c030
            equals: 1
            every: 6-60
          - id: wall
            title: The wall is drawn
            kind: memory
            range: $04cc-$04cf
            equals: [$40, $41, $41, $42]
            after: 8
          - id: paddle
            title: The paddle is drawn
            kind: memory
            range: $0781-$0785
            equals: [$43, $a0, $a0, $a0, $44]
            after: 8
          - id: ball
            title: The ball is on
            kind: sprite
            sprite: 0
            on: true
            after: 8
          - id: brick
            title: The ball takes a brick
            kind: memory
            range: $c023
            equals: 35
            by: 8-14

  modify:
    solution: states-lost.asm
    library: [bricks.asm, paddle.asm, cell.asm, plot.asm, field.asm, ball.asm]
    keys: joystick
    stop: frames
    frames: 100
    runs:
      - id: fire
        title: With fire pressed in frames 3 to 5, and the paddle left alone
        input:
          - { frames: 3-5, joy2: fire }
        checks:
          - id: playing
            title: state is 1 while the ball flies
            kind: memory
            range: $c030
            equals: 1
            every: 6-60
          - id: lost
            title: state becomes 2 when the ball reaches the bottom wall
            kind: memory
            range: $c030
            equals: 2
            by: 62-67
          - id: hidden
            title: The ball is off then
            kind: sprite
            sprite: 0
            on: false
            after: 75
          - id: again
            title: 20 frames later state is 1 again
            kind: memory
            range: $c030
            equals: 1
            by: 82-87
          - id: served
            title: And the ball is on, flying up from Y 134
            kind: sprite
            sprite: 0
            on: true
            y: 110-134
            after: 90
    hints:
      - >-
        Three things: a third address in the table, a test in `play` that sends the game to
        state 2, and the code of state 2 at a label `lost`.
      - check: lost
        text: >-
          In `play`, after `jsr moveball`: `lda bally`, `cmp #234`, `bcs miss`. At `miss`, switch
          the ball off (0 into `$D015`), put 20 into a byte `timer`, 2 into `state`, and
          `jmp loop`.
      - check: again
        text: >-
          `lost` counts: `dec timer`, and as long as it is not 0, `jmp loop`. When it is 0:
          `jsr serve`, 1 into `state`, `jmp loop`.
      - check: playing
        text: >-
          The table must list the states in the order of their numbers:
          `.word title, play, lost`.
      - diagnostic: branch-out-of-range
        text: >-
          A branch reaches only about 127 bytes. Branch over a `jmp loop` instead: `beq next`,
          `jmp loop`, and `next:` on the line after.

  make:
    starter: game.asm
    solution: game-solution.asm
    library: [bricks.asm, paddle.asm, cell.asm, plot.asm, field.asm, ball.asm]
    keys: joystick
    stop: frames
    frames: 110
    runs:
      - id: paddle
        title: With fire, then the joystick held right in frames 10 to 24
        input:
          - { frames: 3-5, joy2: fire }
          - { frames: 10-24, joy2: right }
        checks:
          - id: three
            title: The game starts with 3 balls
            kind: memory
            range: $c032
            equals: 3
            after: 8
          - id: digit
            title: The top wall shows a 3 in column 19
            kind: memory
            range: $0413
            equals: $33
            after: 8
          - id: digit-white
            title: The digit is white
            kind: memory
            range: $d813
            equals: 1
            after: 8
          - id: moved
            title: The paddle moves to column 32
            kind: memory
            range: $c000
            equals: 32
            after: 30
          - id: returned
            title: The paddle sends the ball back up
            kind: memory
            range: $c030
            equals: 1
            every: 6-110
          - id: kept
            title: No ball is lost
            kind: memory
            range: $c032
            equals: 3
          - id: second
            title: The ball takes a second brick
            kind: memory
            range: $c023
            equals: 34
      - id: idle
        title: With fire, the paddle left alone, and fire again in frames 290 to 292
        frames: 300
        input:
          - { frames: 3-5, joy2: fire }
          - { frames: 290-292, joy2: fire }
        checks:
          - id: first-lost
            title: The first lost ball leaves 2
            kind: memory
            range: $c032
            equals: 2
            after: 70
          - id: digit-2
            title: The top wall shows a 2
            kind: memory
            range: $0413
            equals: $32
            after: 70
          - id: second-lost
            title: The second leaves 1
            kind: memory
            range: $c032
            equals: 1
            after: 160
          - id: over
            title: After the third, state becomes 3
            kind: memory
            range: $c030
            equals: 3
            by: 275-285
          - id: words
            title: The screen says GAME OVER
            kind: text
            at: $05ef
            equals: game over
            after: 285
          - id: digit-0
            title: The top wall shows a 0
            kind: memory
            range: $0413
            equals: $30
            after: 285
          - id: stays
            title: The game stays over until fire is pressed
            kind: memory
            range: $c030
            equals: 3
            after: 289
          - id: new-game
            title: Fire starts a new game with 3 balls
            kind: memory
            range: $c032
            equals: 3
            after: 298
          - id: new-state
            title: And state is 1
            kind: memory
            range: $c030
            equals: 1
            after: 298
    hints:
      - >-
        Work in this order: count the balls down in `miss`; show the number with a subroutine
        `showlives`; then state 3 with its code at `over` and its address in the table.
      - check: first-lost
        text: '`dec lives` at `miss`, where the ball is lost.'
      - check: digit
        text: >-
          `showlives`: white into `$02`, `lda lives`, `clc`, `adc #$30` for the digit's screen
          code, column 19 in X, row 0 in Y, `jsr plot`. Call it in `newgame` after `sta lives`,
          and at `miss` after `dec lives`.
      - check: digit-white
        text: '`plot` takes the colour from `$02`: store 1 there before the `jsr plot`.'
      - check: over
        text: >-
          When the timer of state 2 runs out, look at `lives` before serving: `lda lives`,
          `beq gameover`. At `gameover`, write the words and put 3 into `state`.
      - check: words
        text: >-
          Copy the `ttloop` loop of `totitle`: 9 characters from a second text,
          `gotext: .text "game over"`, to `$05EF`, and white into `$D9EF`.
      - check: new-game
        text: >-
          `over` reads the fire button as `title` does. When it is held: `jsr newgame`, 1 into
          `state`.
      - check: new-state
        text: 'The table needs a fourth address: `.word title, play, lost, over`.'
      - diagnostic: branch-out-of-range
        text: >-
          A branch reaches only about 127 bytes. Branch over a `jmp loop` instead: `beq again`,
          `jmp loop`, and `again:` on the line after.

quiz:
  recall:
    - id: vector
      question: >-
        `$0314` and `$0315` hold `$31` and `$EA`. Where does `jmp ($0314)` go? Answer in hex.
      answer: $ea31
      notation: hex
    - id: fire-bit
      question: Which bit of `$DC00` is the fire button of joystick 2?
      answer: 4
    - id: asl
      question: A holds 3. What does it hold after `asl`?
      answer: 6

review:
  - id: indirect
    question: >-
      `jump` and `jump` + 1 hold `$40` and `$09`. Where does `jmp (jump)` go? Answer in hex.
    answer: $0940
    notation: hex
  - id: word
    question: Which bytes does `.word $1234` put into the program, in order?
    choices: ['$34, $12', '$12, $34']
    answer: '$34, $12'
  - id: times-two
    question: >-
      The table has 2 bytes per state. At which offset in the table does the address of state 3
      start?
    answer: 6
  - id: who-changes
    question: In the project, which state's code can change `state` from 2 to 3?
    choices: [the code of state 2, the code of state 3, any of them]
    answer: the code of state 2
  - id: paddle-y
    question: >-
      The paddle is on row 22, whose top line is Y 226 for a sprite. At which Y does the 8-pixel
      ball sit exactly on top of it?
    answer: 218
---

## Recall

From lessons 3.5, 5.2 and 7.1.

## Learn

### What a game does depends on its state

A game is not one loop. While the title shows, it waits for the fire button and nothing moves.
While you play, the ball flies. When the ball is lost, everything stops for a moment. Pong did
this with flags: `serve` and `over`, tested in the main loop. Every new situation would add a
flag, and tests for it in more and more places.

The other way is one byte, `state`, that says which situation the game is in, and one piece of
code per state:

| `state` | Name      | Each frame                                    | Goes on to         |
| ------- | --------- | --------------------------------------------- | ------------------ |
| 0       | title     | reads the fire button                         | 1, when it is held |
| 1       | playing   | moves the paddle and the ball, tests for hits | 2, at a lost ball  |
| 2       | ball lost | counts a timer down                           | 1, or 3            |
| 3       | game over | reads the fire button                         | 1, when it is held |

The Run program has states 0 and 1. You add the others.

### A table of addresses

The main loop has to get to the code of the current state. Lesson 4.4 kept addresses in two
tables, low bytes and high bytes. `.word` writes both bytes of an address into the program, the
low byte first, so one table does:

```
states: .word title, play
```

The address of state n starts at `states` + 2 × n. So the loop doubles `state` with `asl` and
copies the two bytes to `jump` and `jump` + 1:

```
lda state
asl          ; state * 2
tax
lda states,x
sta jump     ; low byte
lda states+1,x
sta jump+1   ; high byte
jmp (jump)
```

`states+1,x` is the byte after `states,x`: the assembler does the sum.

### `jmp` with brackets

`jmp (jump)` does not jump to `jump`. It reads two bytes there, low byte first, and jumps to the
address they make. Lesson 7.1 met it in the KERNAL: `jmp ($0314)`. It is a `jmp`, not a `jsr`: no
return address is pushed, so each state's code ends with `jmp loop`.

A new state costs one more address in the table and its code. The loop does not change.

### Who changes the state

Each state decides itself when it is over, and stores the next state's number. `title` waits for
fire, calls `newgame` to set everything up, and stores 1. Things to do once, on the way into a
state, happen at that moment: `newgame` draws the wall once, not in every frame of the game.

### The paddle

The paddle is five characters on row 22, as in lesson 5.4, with the round ends of lesson 8.4.
`movepad` and `hitpad` are in `paddle.asm`. `hitpad` uses what you know: the top line of row 22
is Y 50 + 8 × 22 = 226, so the ball sits on it at Y 218. When the ball flies down and has reached
Y 218, `hitpad` looks at row 22 under the middle of the ball. If that cell is not a space, the
paddle is there, and the ball turns round.

`hitbrick` in `bricks.asm` is the hit of lesson 8.3, and it tells a brick by its screen code,
`$40` to `$42`. When `left` reaches 0 it draws a new wall.

## Predict

Read the main loop and the two states. Nobody presses fire.

## Run

Press **Assemble & run**: PRESS FIRE. Click the C64 screen and press SPACE or Ctrl, the fire
button: the wall, the paddle and the ball appear. Move the paddle with the arrow keys and keep the
ball up. If you miss, it bounces off the bottom wall: this game cannot be lost yet.

Press **Assemble & run** again and leave the title on. Put a breakpoint on `jmp (jump)` (line 38):
the C64 stops there in the next frame. Type `$C040` into the address field above the memory view
and read the two bytes of `jump`, low byte first. Press **Step**: the address of the next
instruction is the one you read, the first line of `title`.

## Modify

Add state 2, the lost ball. When the ball reaches the bottom wall, at Y 234, it disappears and
the game waits 20 frames. Then `serve` brings the next ball and the game is in state 1 again.
Keep the 20 frames in a byte `timer` at `$C031`.

## Make

The module project: the ball breaks bricks. The program has the states 0 to 2. Make it a game
that can be lost:

- The player has three balls. `lives` (`$C032`) counts them: 3 at the start of a game, one fewer
  for each lost ball.
- The top wall shows the number as a white digit in column 19.
- When the last ball is lost and the 20 frames are over, the game goes to state 3: GAME OVER in
  white on row 12 from column 15, where the title's words were.
- In state 3, the fire button starts a new game.
