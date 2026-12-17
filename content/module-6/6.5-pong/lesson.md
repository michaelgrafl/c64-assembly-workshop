---
title: Pong

project:
  starter: main.asm
  files: [paddles.asm, score.asm, pictures.asm]
  library: [ball.asm, plot.asm, field.asm]
  export: pong.prg
  keys: joystick
  stop: frames
  frames: 20
  milestones:
    - id: court
      title: The court
      description: |
        Show the three sprites on the playfield: the ball (sprite 0) in the middle at X 176,
        Y 138, your paddle (sprite 1) at X 40 and the computer's (sprite 2) at X 320, both at
        Y 130, all white. Keep the paddles' Y in `pady1` and `pady2` and the ball's place in
        `ballx`, `ballxh` and `bally`, and write the sprites' registers from them once per frame,
        right after `jsr wait`.
      checks:
        - id: court-assembles
          title: The program assembles
          kind: assembles
        - id: court-ball
          title: The ball is on, white, at X 176, Y 138, its picture at $2000
          kind: sprite
          sprite: 0
          on: true
          x: 176
          y: 138
          colour: 1
          data: $2000
          after: 20
        - id: court-left
          title: Your paddle is on, white, at X 40, Y 130, its picture at $2040
          kind: sprite
          sprite: 1
          on: true
          x: 40
          y: 130
          colour: 1
          data: $2040
          after: 20
        - id: court-right
          title: The computer's paddle is on, white, at X 320, Y 130, the same picture
          kind: sprite
          sprite: 2
          on: true
          x: 320
          y: 130
          colour: 1
          data: $2040
          after: 20
        - id: court-vars
          title: pady1 and pady2 hold 130
          kind: memory
          range: $c000-$c001
          equals: [130, 130]
          after: 20
      hints:
        - >-
          Lesson 6.1's Make showed two sprites; this is three. Sprite n has its pointer at
          `$07F8` + n, its colour at `$D027` + n, its X at `$D000` + 2 × n and its Y at
          `$D001` + 2 × n. `%00000111` in `$D015` switches on sprites 0, 1 and 2.
        - check: court-ball
          text: >-
            Set `ballx` to 176, `ballxh` to 0 and `bally` to 138, then `jsr showball` (it is in
            `ball.asm`). The pointer for `$2000` is `$80`.
        - check: court-left
          text: >-
            The paddle's picture is at `$2040`, 64 bytes after the ball's: its pointer is `$81`.
            Sprite 1's X is `$D002` and its Y `$D003`.
        - check: court-right
          text: >-
            320 does not fit in 8 bits: store `#<320` in `$D004` and set bit 2 of `$D010`, sprite
            2's bit 8 of X (lesson 6.2). `showball` keeps that bit when it writes `$D010`.
        - check: court-vars
          text: >-
            Store 130 in `pady1` and `pady2` at the start. A subroutine `showpads` in
            `paddles.asm` copies them to `$D003` and `$D005`; call it once per frame.
    - id: player
      title: Your paddle follows the joystick
      description: |
        While joystick 2 is held up, your paddle moves up 4 pixels per frame; held down, 4 pixels
        down. It stops at the walls: its Y stays between 58 and 218.
      runs:
        - id: player-up
          title: With the joystick held up for 10 frames
          frames: 30
          input:
            - { frames: 5-14, joy2: up }
          checks:
            - id: up-moves
              title: Your paddle moves up 4 pixels per frame
              kind: sprite-moves
              sprite: 1
              dx: 0
              dy: -4
              every: 6-14
            - id: up-stops
              title: It stops when the joystick is let go
              kind: sprite-moves
              sprite: 1
              dx: 0
              dy: 0
              every: 17-30
        - id: player-top
          title: With the joystick held up for 40 frames
          frames: 40
          input:
            - { frames: 1-, joy2: up }
          checks:
            - id: top-wall
              title: Your paddle stops at the top wall, Y 58
              kind: sprite
              sprite: 1
              y: 58
              every: 30-40
        - id: player-down
          title: With the joystick held down for 40 frames
          frames: 40
          input:
            - { frames: 1-, joy2: down }
          checks:
            - id: bottom-wall
              title: Your paddle stops at the bottom wall, Y 218
              kind: sprite
              sprite: 1
              y: 218
              every: 30-40
      hints:
        - >-
          As the paddle of lesson 5.4, but up and down, and in pixels: bit 0 of `$DC00` is 0 while
          the joystick is held up, bit 1 while it is held down. Add or subtract 4 in `pady1`;
          `showpads` moves the sprite in the next frame.
        - check: up-moves
          text: >-
            Up is towards smaller Y: `sec`, `lda pady1`, `sbc #4`, `sta pady1`, once per frame
            while bit 0 of `$DC00` is 0.
        - check: top-wall
          text: >-
            Before moving up, compare: `lda pady1`, `cmp #59`, and `bcc` past the move when Y is 58
            already. From 130, eighteen steps of 4 end at 58 exactly.
        - check: bottom-wall
          text: >-
            Before moving down: `cmp #218` and `bcs` past the move. At Y 218 the paddle's last
            row of pixels is 3 lines above the bottom wall.
    - id: serve
      title: The serve
      description: |
        The ball waits in the middle for 40 frames, then flies: 4 pixels left and 1 down per
        frame (`dx` = −4 in two bytes, `dy` = 1). Count the wait down in `serve`. While it flies,
        `moveball` and `bouncey` from `ball.asm` move it and turn it round at the top and bottom
        walls.
      frames: 70
      checks:
        - id: serve-waits
          title: The ball stays in the middle while it waits
          kind: sprite
          sprite: 0
          x: 176
          y: 138
          every: 3-38
        - id: serve-flies
          title: Then it flies 4 pixels left and 1 down per frame
          kind: sprite-moves
          sprite: 0
          dx: -4
          dy: 1
          every: 45-70
      hints:
        - >-
          Set `serve` to 40 where the ball is put in the middle. In the loop: while `serve` is
          not 0, `dec serve` and go round again; when it is 0, `jsr moveball` and `jsr bouncey`.
        - check: serve-waits
          text: >-
            The ball must not move for the first 40 frames: `lda serve`, `beq` to the flying
            part, else `dec serve` and `jmp loop`.
        - check: serve-flies
          text: >-
            −4 in two bytes is `$FFFC`: `$FC` in `dx` and `$FF` in `dxh` (lesson 6.3). `dy` is 1.
    - id: bounce
      title: The ball bounces off the paddles
      description: |
        When the ball reaches a paddle it turns round: `dx` becomes 0 − `dx`. Where it hits the
        paddle sets `dy`: −3, −1, +1 or +3 for the paddle's four quarters, from the top. The
        section "The ball and a paddle" in the brief has the numbers. When the paddle is not
        there, the ball flies on.
      runs:
        - id: bounce-low
          title: With your paddle moved 24 pixels down, so that its bottom end meets the ball
          frames: 112
          input:
            - { frames: 5-10, joy2: down }
          checks:
            - id: low-back
              title: The ball comes back, 4 pixels right and 3 down per frame
              kind: sprite-moves
              sprite: 0
              dx: 4
              dy: 3
              every: 78-90
            - id: low-wall
              title: The bottom wall still turns it round
              kind: sprite-moves
              sprite: 0
              dx: 4
              dy: -3
              every: 100-112
        - id: bounce-high
          title: With your paddle moved 44 pixels down, so that its top end meets the ball
          frames: 90
          input:
            - { frames: 5-15, joy2: down }
          checks:
            - id: high-back
              title: The ball comes back, 4 pixels right and 3 up per frame
              kind: sprite-moves
              sprite: 0
              dx: 4
              dy: -3
              every: 78-90
        - id: bounce-miss
          title: With your paddle left in the middle
          frames: 80
          checks:
            - id: miss-flies-on
              title: The ball misses the paddle and flies on to the left wall
              kind: sprite
              sprite: 0
              x: 0-40
              by: 80
      hints:
        - >-
          Write `hitpads` in `paddles.asm` and call it after `bouncey`. For your paddle: only
          when the ball flies left (`dxh` is `$FF`, not 0), `ballxh` is 0 and `ballx` is from
          37 to 44. Then `bally` + 7 − `pady1` is 0 to 27 when they touch.
        - check: low-back
          text: >-
            Turn `dx` round in two bytes as `turnx` did in lesson 6.4. For `dy`: shift the
            0-to-27 number right three times (`lsr`) to get the quarter, 0 to 3, and take `dy`
            from a table of four bytes: `$FD`, `$FF`, 1, 3.
        - check: high-back
          text: >-
            The top quarter gives −3, `$FD`. If the ball flies through the top of the paddle,
            look at the sum again: add 7 to `bally` first, then subtract `pady1`.
        - check: miss-flies-on
          text: >-
            `cmp #28` after the subtraction: with C set the paddle is not there (a ball above the
            paddle gives a number near 255), and `dx` must stay as it is.
        - check: low-wall
          text: >-
            `jsr bouncey` must still run in every frame the ball flies.
    - id: computer
      title: The computer's paddle
      description: |
        The computer's paddle follows the ball, 2 pixels per frame: up while `bally` is less than
        `pady2` + 2, down while `bally` is more than `pady2` + 10, and it stays between Y 58 and
        Y 218 like yours. The ball bounces off it as off yours: it is there when `ballxh` is 1
        and `ballx` is from 56 to 63 (X 312 to 319), flying right.
      runs:
        - id: computer-steep
          title: With your paddle's bottom end meeting the ball, so that it comes back steeply
          frames: 135
          input:
            - { frames: 5-10, joy2: down }
          checks:
            - id: steep-still
              title: The computer's paddle stays while the ball waits level with it
              kind: sprite-moves
              sprite: 2
              dx: 0
              dy: 0
              every: 3-38
            - id: steep-down
              title: It follows the ball down, 2 pixels per frame
              kind: sprite-moves
              sprite: 2
              dx: 0
              dy: 2
              every: 82-92
            - id: steep-up
              title: And up again after the ball turned at the bottom wall, 2 pixels per frame
              kind: sprite-moves
              sprite: 2
              dx: 0
              dy: -2
              every: 112-132
        - id: computer-return
          title: With the lower half of your paddle meeting the ball, so that it comes back gently
          frames: 152
          input:
            - { frames: 5-11, joy2: down }
          checks:
            - id: return-back
              title: The computer's paddle sends the ball back to you
              kind: sprite
              sprite: 0
              x: 260-290
              after: 150
      hints:
        - >-
          Write `computer` in `paddles.asm` and call it once per frame. Two tests: `bally` − 2
          less than `pady2` means up, `bally` − 10 more than `pady2` means down, anything else
          stay. Move with two `dec pady2` or two `inc pady2`.
        - check: steep-still
          text: >-
            At the start `bally` is 138 and `pady2` 130: 138 is between 132 and 140, so the
            paddle stays. If yours moves, check the two numbers, 2 and 10.
        - check: steep-down
          text: >-
            `lda bally`, `sec`, `sbc #10`, `cmp pady2`: equal means stay (`beq`), and after
            that C set means the ball is lower: move down, unless `pady2` is 218 or more.
        - check: steep-up
          text: >-
            `lda bally`, `sec`, `sbc #2`, `cmp pady2`: C clear means the ball is higher: move up,
            unless `pady2` is 58.
        - check: return-back
          text: >-
            In `hitpads`, when the ball flies right (`dxh` is 0): `ballxh` must be 1 and `ballx`
            from 56 to 63, and the sum uses `pady2`. The rest is the same code as for your paddle.
    - id: score
      title: Points
      description: |
        When the ball reaches the left wall (X 32 or less), the computer gets a point; at the
        right wall (X 328 or more), you do. Keep the points in `score1` (yours) and `score2` and
        show them as white digits in the top wall: yours in column 17 of row 0, the computer's
        in column 22. After a point the ball goes back to the middle, waits 40 frames and flies
        on with the `dx` and `dy` it had.
      runs:
        - id: score-lost
          title: With your paddle left in the middle
          frames: 130
          checks:
            - id: lost-zero
              title: The score starts as 0 and 0; your digit is in column 17 of the top wall
              kind: memory
              range: $0411
              equals: $30
              after: 5
            - id: lost-zero-right
              title: The computer's digit is in column 22
              kind: memory
              range: $0416
              equals: $30
              after: 5
            - id: lost-white
              title: Your digit is white
              kind: memory
              range: $d811
              mask: $0f
              equals: 1
              after: 5
            - id: lost-white-right
              title: The computer's digit is white
              kind: memory
              range: $d816
              mask: $0f
              equals: 1
              after: 5
            - id: lost-point
              title: The ball passes you and the computer has 1 point
              kind: memory
              range: $0416
              equals: $31
              after: 80
            - id: lost-middle
              title: The ball waits in the middle again
              kind: sprite
              sprite: 0
              x: 176
              y: 138
              every: 82-112
            - id: lost-again
              title: Then it flies towards you again
              kind: sprite-moves
              sprite: 0
              dx: -4
              dy: 1
              every: 122-130
        - id: score-won
          title: With your paddle's bottom end meeting the ball, which the computer then misses
          frames: 150
          input:
            - { frames: 5-10, joy2: down }
          checks:
            - id: won-point
              title: You have 1 point and the computer 0
              kind: memory
              range: $0411
              equals: $31
              after: 150
            - id: won-zero
              title: The computer still has 0
              kind: memory
              range: $0416
              equals: $30
              after: 150
      hints:
        - >-
          Write `goals` and `showscore` in `score.asm`. `goals` is `bouncex` of lesson 6.4 with
          points in place of turning round: `inc score2` at the left wall, `inc score1` at the
          right one, then show the score and put the ball back in the middle.
        - check: lost-zero
          text: >-
            A digit's screen code is `$30` plus the number. `showscore`: `lda #1`, `sta $02` for
            white, `ldy #0`, `lda score1`, `clc`, `adc #$30`, `ldx #17`, `jsr plot`; the same
            with `score2` and `ldx #22`. Call it once at the start too, after `jsr field`.
        - check: lost-point
          text: >-
            The left wall is `ballxh` 0 and `ballx` 32 or less: `cmp #33`, and C clear means a
            point for the computer.
        - check: lost-middle
          text: >-
            After a point, do what the start does with the ball: X 176, Y 138, `serve` 40. Put
            those lines in a subroutine and call it from both places. Leave `dx` and `dy` alone.
        - check: won-point
          text: >-
            The right wall is `ballxh` 1 and `ballx` 72 or more (256 + 72 = 328): `cmp #72`, and
            C set means a point for you.
    - id: win
      title: The end of the match
      description: |
        The first to 3 points wins. Then the ball's sprite goes off, the paddles stop, and
        GAME OVER is written in white on row 12 from column 15. Keep a 1 in `over` while the
        match is over. Fire on joystick 2 starts a new match at 0 : 0.
      runs:
        - id: win-lost
          title: With your paddle left in the middle, and fire held from frame 250
          frames: 265
          input:
            - { frames: 250-, joy2: fire }
          checks:
            - id: end-score
              title: The computer has 3 points
              kind: memory
              range: $0416
              equals: $33
              after: 245
            - id: end-text
              title: GAME OVER is on row 12, from column 15
              kind: memory
              range: $05ef-$05f7
              equals: [7, 1, 13, 5, $20, 15, 22, 5, 18]
              after: 245
            - id: end-white
              title: It is white
              kind: ink
              range: $05ef-$05f7
              equals: 1
              after: 245
            - id: end-ball
              title: The ball's sprite is off
              kind: sprite
              sprite: 0
              on: false
              after: 245
            - id: end-paddle-left
              title: Your paddle is still on
              kind: sprite
              sprite: 1
              on: true
              after: 245
            - id: end-paddles
              title: The computer's paddle is still on
              kind: sprite
              sprite: 2
              on: true
              after: 245
            - id: again-score
              title: After fire the score is 0 and 0 again
              kind: memory
              range: $0416
              equals: $30
              after: 265
            - id: again-text
              title: GAME OVER is gone
              kind: memory
              range: $05ef-$05f7
              equals: $20
              after: 265
            - id: again-ball
              title: The ball is back in the middle
              kind: sprite
              sprite: 0
              on: true
              x: 176
              y: 138
              after: 265
      hints:
        - >-
          After a point, compare both scores with 3. At 3: store 1 in `over`, store `%00000110` in
          `$D015`, and write the nine screen codes of GAME OVER to `$05EF` on and a 1 to `$D9EF`
          on. In the loop, when `over` is not 0, skip everything but the fire button.
        - check: end-text
          text: >-
            Row 12, column 15 is `$0400` + 12 × 40 + 15 = `$05EF`. The screen codes are 7, 1, 13,
            5, `$20`, 15, 22, 5, 18: put them in a `.byte` table and copy it with a loop.
        - check: end-ball
          text: >-
            `%00000110` in `$D015` leaves sprites 1 and 2 on and switches the ball off.
        - check: again-score
          text: >-
            Fire is bit 4 of `$DC00`, 0 while held. Give the first line of the program a label
            and `jmp` to it: the start sets everything up again, the scores and `over` too, and
            `field` clears the text.
        - check: again-ball
          text: >-
            The start must switch all three sprites on again and store 0 in `over`.
---

Your first whole game. You play the left paddle with joystick 2; the computer plays the right one.
A project has no steps: this brief says what the game does, and each milestone below has tests
that run when you press **Assemble & run**. Work through the milestones in order.

Click the C64 screen to play: the arrow keys are the joystick, SPACE or Ctrl is fire.

## The rules

- The ball starts in the middle, waits 40 frames, and flies towards you.
- It bounces off the top and bottom walls and off the paddles.
- A ball that reaches the left wall is a point for the computer; the right wall, a point for
  you. Then the ball goes back to the middle, waits, and flies on the way it flew.
- The first to 3 points wins. Fire starts a new match.

## The screen

The playfield is `field` of lesson 5.4: walls in rows 0 and 24 and columns 0 and 39. The score is
two digits in the top wall, yours in column 17 and the computer's in column 22.

| Sprite | What           | X   | Y at the start | Picture |
| ------ | -------------- | --- | -------------- | ------- |
| 0      | the ball       | 176 | 138            | `$2000` |
| 1      | your paddle    | 40  | 130            | `$2040` |
| 2      | the computer's | 320 | 130            | `$2040` |

The paddle's picture is 4 pixels wide and 21 high, at the left of the sprite. So your paddle
covers X 40 to 43, and the computer's X 320 to 323. A paddle's Y goes from 58, under the top
wall, to 218.

## The ball and a paddle

The ball is 8 pixels wide. Flying left 4 pixels per frame from X 176, it reaches X 44, where its
left edge touches your paddle. Flying right, it reaches X 312, where its right edge touches the
computer's.

A paddle is there when the ball's 8 rows and the paddle's 21 rows overlap:

```
lda bally
clc
adc #7
sec
sbc pady1   ; 0 to 27: they touch
```

Anything from 28 up is a miss. Shifted right three times, 0 to 27 becomes 0 to 3: the quarter of
the paddle that the ball hit, from the top. The ball flies on with `dy` −3, −1, +1 or +3. So the
ends of the paddle send the ball off steeply, and the computer's paddle, at 2 pixels per frame,
cannot always follow a steep ball.

## The memory map

`main.asm` gives these names. The tests read the sprites and the screen, and `pady1` and `pady2`.

| Name     | Address | What                         |
| -------- | ------- | ---------------------------- |
| `pady1`  | `$C000` | your paddle's Y              |
| `pady2`  | `$C001` | the computer's paddle's Y    |
| `ballx`  | `$C010` | the ball's X, its low 8 bits |
| `ballxh` | `$C011` | the ball's X, bit 8          |
| `bally`  | `$C012` | the ball's Y                 |
| `dx`     | `$C013` | X velocity, low byte         |
| `dxh`    | `$C014` | X velocity, high byte        |
| `dy`     | `$C015` | Y velocity                   |
| `score1` | `$C020` | your points                  |
| `score2` | `$C021` | the computer's points        |
| `serve`  | `$C022` | frames until the ball flies  |
| `over`   | `$C023` | 1 when the match is over     |

## The files

- `main.asm`: the names, the start and the frame loop. It includes the other files.
- `paddles.asm` and `score.asm`: empty, for your subroutines. You can add files of your own
  with **+**; include them in `main.asm` before `pictures.asm`.
- `pictures.asm`: the ball's and the paddle's pictures at `$2000` and `$2040`. It sets its own
  address, so it must be included last. Redraw them in the **Sprites** tab if you like.
- `ball.asm` (read-only): `showball`, `moveball`, `bouncey` and `wait` from lesson 6.4.
  `showball` now leaves the other sprites' bits in `$D010` alone.
- `plot.asm` and `field.asm` (read-only): as in module 5.

## The frame loop

Do the frame's work in this order, so that the tests see the game as the reference does:

1. `jsr wait`, then write the sprites' registers (`showball`, and the paddles' Y).
2. Move your paddle, then the computer's.
3. If the ball still waits, count `serve` down. Else: `moveball`, `bouncey`, then the paddles,
   then the side walls.

When it works, **Export** gives you `pong.prg`. To play a longer match, change the 3; the last
milestone's tests then show red, and that is all right.
