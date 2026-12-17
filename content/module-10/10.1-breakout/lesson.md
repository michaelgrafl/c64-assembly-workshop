---
title: Breakout

project:
  starter: main.asm
  export: breakout.prg
  keys: joystick
  stop: frames
  frames: 30
  milestones:
    - id: frame
      title: A frame loop on a raster interrupt
      description: |
        Make the border and the background black and draw the walls: light grey solid blocks
        (`$A0`) in row 0, and in columns 0 and 39 down to row 23. Then let a raster interrupt at
        line 250 do one frame's work, and the main program loop on one `jmp`. The only work so
        far: count `tick` up by 1.
      checks:
        - id: frame-assembles
          title: The program assembles
          kind: assembles
        - id: frame-black
          title: The border and the background are black
          kind: memory
          range: $d020-$d021
          mask: $0f
          equals: 0
          after: 8
        - id: frame-top
          title: Row 0 is a wall
          kind: memory
          range: $0400-$0427
          equals: $a0
          after: 8
        - id: frame-left
          title: So is column 0, down to row 23
          kind: memory
          range: $0798
          equals: $a0
          after: 8
        - id: frame-right
          title: And column 39
          kind: memory
          range: $07bf
          equals: $a0
          after: 8
        - id: frame-inside
          title: The playfield between them is empty
          kind: memory
          range: $0429-$044e
          equals: $20
          after: 8
        - id: frame-irq
          title: The VIC-II may send raster interrupts
          kind: memory
          range: $d01a
          mask: $01
          equals: 1
          after: 8
        - id: frame-tick
          title: tick counts the frames
          kind: change
          address: $c02f
          amount: 1
          every: 8-30
      hints:
        - >-
          Lesson 7.2 has the raster interrupt, step by step, and lesson 7.3 a game's frame in one.
          `field` of lesson 4.5 draws the walls. Here it leaves row 24 empty for the status line.
        - check: frame-irq
          text: >-
            `sei`, switch CIA 1's timer interrupts off (`$7F` into `$DC0D`, then read it), your
            handler's address into `$0314` and `$0315`, 250 into `$D012`, bit 7 of `$D011` clear,
            1 into `$D01A`, `cli`.
        - check: frame-tick
          text: >-
            The handler stores 1 to `$D019`, or the interrupt comes again at once. It ends with
            `jmp $ea81`. One `inc tick` per interrupt.
        - check: frame-inside
          text: Clear the screen first, then draw the walls.
    - id: paddle
      title: The paddle
      description: |
        The paddle is five white cells on row 22: the screen codes `$43`, `$A0`, `$A0`, `$A0`,
        `$44`. `paddle` is the column of its left end and starts at 17. While joystick 2 is held
        left or right, the paddle moves one column per frame. It stops at the walls: `paddle`
        stays between 1 and 34.
      checks:
        - id: paddle-starts
          title: paddle is 17
          kind: memory
          range: $c000
          equals: 17
          after: 8
        - id: paddle-drawn
          title: The paddle is drawn on row 22, columns 17 to 21
          kind: memory
          range: $0781-$0785
          equals: [$43, $a0, $a0, $a0, $44]
          after: 8
        - id: paddle-white
          title: It is white
          kind: memory
          range: $db81-$db85
          mask: $0f
          equals: 1
          after: 8
      runs:
        - id: paddle-left
          title: With the joystick held left from frame 8
          frames: 40
          input:
            - { frames: 8-, joy2: left }
          checks:
            - id: left-moves
              title: The paddle moves one column left per frame
              kind: change
              address: $c000
              amount: -1
              every: 10-20
            - id: left-stops
              title: It stops at column 1
              kind: memory
              range: $c000
              equals: 1
              every: 30-40
            - id: left-drawn
              title: It is drawn there
              kind: memory
              range: $0771-$0775
              equals: [$43, $a0, $a0, $a0, $44]
              after: 40
            - id: left-erased
              title: And rubbed out where it was
              kind: memory
              range: $0776-$0785
              equals: $20
              after: 40
        - id: paddle-right
          title: With the joystick held right from frame 8
          frames: 40
          input:
            - { frames: 8-, joy2: right }
          checks:
            - id: right-stops
              title: The paddle stops at column 34
              kind: memory
              range: $c000
              equals: 34
              every: 30-40
            - id: right-drawn
              title: It is drawn there, against the right wall
              kind: memory
              range: $0792-$0797
              equals: [$43, $a0, $a0, $a0, $44, $a0]
              after: 40
      hints:
        - >-
          This is the paddle of lesson 5.4 with the round ends of lesson 8.4: `movepad` rubs it
          out, changes `paddle`, and draws it again. Call it once per frame, from the interrupt.
        - check: paddle-drawn
          text: >-
            Row 22 starts at `$0770`. Draw the paddle once while setting up, too. `$43` and
            `$44` look like a paddle's ends only with your own characters (lesson 8.4).
        - check: left-stops
          text: 'Before moving left: `cpx #1`, and `beq` past the `dex`.'
        - check: right-stops
          text: 'Before moving right: `cpx #34`, and `beq` past the `inx`.'
        - check: left-erased
          text: Rub out all five cells at the old column before `paddle` changes.
    - id: ball
      title: The ball
      description: |
        The ball is sprite 0, white, its picture at `$2000`. While `state` is 0 it sits on the
        middle of the paddle and moves with it: X = 8 × `paddle` + 40, Y 218. Pressing fire makes
        `state` 1, and the ball flies 2 pixels right and 2 up per frame. It bounces off the side
        walls, the top wall and the paddle. Where it lands on the paddle sets `dx` (the brief's
        "The ball and the paddle"). At Y 234 or more it is lost: `state` is 0 again.
      checks:
        - id: ball-waits
          title: The ball is on, white, on the middle of the paddle at X 176, Y 218
          kind: sprite
          sprite: 0
          on: true
          colour: 1
          data: $2000
          x: 176
          y: 218
          every: 8-30
      runs:
        - id: ball-follows
          title: With the joystick held right from frame 8, without fire
          frames: 34
          input:
            - { frames: 8-, joy2: right }
          checks:
            - id: follows-right
              title: The ball moves with the paddle, to X 312
              kind: sprite
              sprite: 0
              x: 312
              y: 218
              after: 34
        - id: ball-serve
          title: With fire pressed in frames 8 and 9
          frames: 30
          input:
            - { frames: 8-9, joy2: fire }
          checks:
            - id: serve-state
              title: state becomes 1
              kind: memory
              range: $c030
              equals: 1
              by: 8-11
            - id: serve-flies
              title: The ball flies 2 pixels right and 2 up per frame
              kind: sprite-moves
              sprite: 0
              dx: 2
              dy: -2
              every: 13-30
        - id: ball-corner
          title: With the ball put at X 320, Y 70, flying up and to the right
          frames: 24
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 64, $c011: 1, $c012: 70, $c013: 2, $c014: 0, $c015: $fe },
              }
          checks:
            - id: corner-back
              title: It bounces off the right wall and the top wall
              kind: sprite-moves
              sprite: 0
              dx: -2
              dy: 2
              every: 20-24
        - id: ball-left
          title: With the ball put at X 40, Y 150, flying down and to the left
          frames: 28
          input:
            - {
                frames: 10,
                set:
                  { $c030: 1, $c010: 40, $c011: 0, $c012: 150, $c013: $fe, $c014: $ff, $c015: 2 },
              }
          checks:
            - id: left-back
              title: It bounces off the left wall
              kind: sprite-moves
              sprite: 0
              dx: 2
              dy: 2
              every: 18-28
        - id: ball-pad-left
          title: With the ball falling onto the paddle's left end
          frames: 34
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 160, $c011: 0, $c012: 200, $c013: 0, $c014: 0, $c015: 2 },
              }
          checks:
            - id: pad-left
              title: It comes back up, 3 pixels left per frame
              kind: sprite-moves
              sprite: 0
              dx: -3
              dy: -2
              every: 24-34
        - id: ball-pad-right
          title: With the ball falling onto the cell right of the paddle's middle
          frames: 34
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 184, $c011: 0, $c012: 200, $c013: 0, $c014: 0, $c015: 2 },
              }
          checks:
            - id: pad-right
              title: It comes back up, 2 pixels right per frame
              kind: sprite-moves
              sprite: 0
              dx: 2
              dy: -2
              every: 25-34
        - id: ball-wedge
          title: With the paddle held against the left wall, and the ball falling onto its left end
          frames: 40
          input:
            - { frames: 5-, joy2: left }
            - {
                frames: 23,
                set: { $c030: 1, $c010: 32, $c011: 0, $c012: 208, $c013: 0, $c014: 0, $c015: 2 },
              }
          checks:
            - id: wedge-free
              title: The wall sends it away, 3 pixels right and 2 up per frame
              kind: sprite-moves
              sprite: 0
              dx: 3
              dy: -2
              every: 33-40
        - id: ball-miss
          title: With the ball falling beside the paddle
          frames: 40
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 100, $c011: 0, $c012: 200, $c013: 0, $c014: 0, $c015: 2 },
              }
          checks:
            - id: miss-falls
              title: It falls past the paddle's row
              kind: sprite
              sprite: 0
              x: 100
              y: 226-240
              by: 22-32
            - id: miss-state
              title: Then state is 0 again
              kind: memory
              range: $c030
              equals: 0
              every: 33-40
            - id: miss-back
              title: And the ball is back on the paddle
              kind: sprite
              sprite: 0
              x: 176
              y: 218
              every: 33-40
      hints:
        - >-
          Write the sprite's registers first in the frame, then the paddle, then the code of the
          state. `showball`, `moveball` and the walls are lessons 6.4 and 9.3, the states lesson
          8.5.
        - check: follows-right
          text: >-
            8 × 34 does not fit in a byte. The third `asl` puts bit 8 into C, and `rol ballxh`
            picks it up. Then add 40 in 16 bits.
        - check: serve-flies
          text: >-
            `dx` is 2 in two bytes, `$02` and `$00`, and `dy` is `$FE`. In state 0 only, look
            at bit 4 of `$DC00`.
        - check: corner-back
          text: >-
            The right wall is X 328 (256 + 72), the top wall Y 58: turn `dx` round in two
            bytes, `dy` in one.
        - check: pad-left
          text: >-
            The paddle's cell is `col` − `paddle`, 0 to 4. Take `dx` from a table of five, in two
            bytes: −3 is `$FD` and `$FF`.
        - check: pad-right
          text: The fourth cell's `dx` is +2, the fifth's +3. Cell 2, the middle, leaves `dx` alone.
        - check: wedge-free
          text: >-
            The paddle sends the ball to the left while it touches the left wall. If every frame
            with X 32 or less turns `dx` round, the ball never gets out. Turn it only when it
            flies towards the wall.
        - check: miss-state
          text: 'After `jsr moveball`: `lda bally`, `cmp #234`, and at C set the ball is lost.'
    - id: bricks
      title: The bricks
      description: |
        Draw the wall: 40 bricks on rows 5 to 9, as the brief's table says, and count them in
        `left`. When the cell ahead of the ball is a brick, the brick goes, `left` counts down,
        and the ball turns round: `dy` becomes 0 − `dy`.
      checks:
        - id: bricks-first
          title: The first brick is on row 5, from column 4
          kind: memory
          range: $04cc-$04cf
          equals: [$40, $41, $41, $42]
          after: 8
        - id: bricks-last
          title: The last one ends at row 9, column 35
          kind: memory
          range: $0588-$058b
          equals: [$40, $41, $41, $42]
          after: 8
        - id: bricks-all
          title: There are 40 bricks on the screen
          kind: count
          range: $04c8-$058f
          values: $40
          min: 40
          max: 40
          after: 8
        - id: bricks-red
          title: Row 5 is red
          kind: memory
          range: $d8cc-$d8eb
          mask: $0f
          equals: 2
          after: 8
        - id: bricks-cyan
          title: Row 9 is cyan
          kind: memory
          range: $d96c-$d98b
          mask: $0f
          equals: 3
          after: 8
        - id: bricks-left
          title: left is 40
          kind: memory
          range: $c023
          equals: 40
          after: 8
      runs:
        - id: bricks-serve
          title: With fire pressed in frames 8 and 9
          frames: 64
          input:
            - { frames: 8-9, joy2: fire }
          checks:
            - id: serve-brick
              title: The ball takes the brick at row 9, columns 28 to 31
              kind: memory
              range: $0584-$0587
              equals: $20
              after: 60
            - id: serve-neighbour
              title: The brick beside it is still there
              kind: memory
              range: $0580-$0583
              equals: [$40, $41, $41, $42]
              after: 60
            - id: serve-left
              title: left is 39
              kind: memory
              range: $c023
              equals: 39
              after: 60
            - id: serve-back
              title: The ball comes back down
              kind: sprite-moves
              sprite: 0
              dx: 2
              dy: 2
              every: 58-64
        - id: bricks-far
          title: With the ball put at X 300, Y 140, flying straight up
          frames: 24
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 44, $c011: 1, $c012: 140, $c013: 0, $c014: 0, $c015: $fe },
              }
          checks:
            - id: far-brick
              title: It takes the last brick of row 9, though its X needs 9 bits
              kind: memory
              range: $0588-$058b
              equals: $20
              after: 22
        - id: bricks-above
          title: With the ball put at X 176, Y 70, falling onto the wall
          frames: 22
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 176, $c011: 0, $c012: 70, $c013: 0, $c014: 0, $c015: 2 },
              }
          checks:
            - id: above-brick
              title: It takes a brick of row 5, from above
              kind: memory
              range: $04d8-$04db
              equals: $20
              after: 22
            - id: above-second
              title: And only that one
              kind: memory
              range: $c023
              equals: 39
              after: 22
            - id: above-back
              title: It turns round when it touches the brick
              kind: sprite
              sprite: 0
              y: 70-81
              after: 20
      hints:
        - >-
          The wall and `smash` are lesson 8.3's. What is new is the cell: lesson 8.1 took the
          middle of the ball, this game takes the cell ahead of it. The brief has the sums.
        - check: bricks-all
          text: >-
            8 bricks per row at columns 4, 8 … 32. Every brick is `$40`, `$41`, `$41`, `$42`.
        - check: serve-brick
          text: >-
            `jsr ahead`, then read that cell. `$40` to `$42` is a brick, and its first column is
            `col` `and #%11111100`. Four spaces rub it out.
        - check: far-brick
          text: >-
            At X 300 `ballx` is 44 and `ballxh` 1. The 9th bit has to go through the division:
            `lsr` for the high byte, then `ror` for the low one (lesson 8.1).
        - check: above-back
          text: >-
            Flying down, look at the line under the ball: row = (Y + 8 − 50) ÷ 8. With the line
            over it, the ball sinks into the brick first.
    - id: score
      title: Score, balls, game over
      description: |
        Write the status line on row 24 in white: SCORE from column 1 with six digits from
        column 7, BALLS from column 17 with one digit in column 23. A brick is worth 10 points on
        row 9, 20 on row 8, up to 50 on row 5. Keep the score in decimal in three bytes. A game
        has three balls. When the last one is lost, `state` becomes 2, the ball's sprite goes off
        and GAME OVER stands on row 12 from column 15. Pressing fire then starts a new game. Its
        first ball waits on the paddle until fire is let go and pressed again.
      checks:
        - id: status-score
          title: The status line says SCORE 000000
          kind: text
          at: $07c1
          equals: score 000000
          after: 8
        - id: status-balls
          title: And BALLS 3
          kind: text
          at: $07d1
          equals: balls 3
          after: 8
        - id: status-white
          title: In white
          kind: memory
          range: $dbc7-$dbcc
          mask: $0f
          equals: 1
          after: 8
        - id: status-lives
          title: lives is 3
          kind: memory
          range: $c032
          equals: 3
          after: 8
      runs:
        - id: score-ten
          title: With the ball put under the wall, flying up
          frames: 22
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 176, $c011: 0, $c012: 134, $c013: 0, $c014: 0, $c015: $fe },
              }
          checks:
            - id: ten-points
              title: A brick of row 9 gives 10 points
              kind: text
              at: $07c7
              equals: '000010'
              after: 22
        - id: score-fifty
          title: With the ball put above the wall, falling
          frames: 22
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 176, $c011: 0, $c012: 70, $c013: 0, $c014: 0, $c015: 2 },
              }
          checks:
            - id: fifty-points
              title: A brick of row 5 gives 50 points
              kind: text
              at: $07c7
              equals: '000050'
              after: 22
        - id: score-carry
          title: With the score set to 9990 and the ball under the wall
          frames: 22
          input:
            - {
                frames: 10,
                set:
                  {
                    $c033: $90,
                    $c034: $99,
                    $c030: 1,
                    $c010: 176,
                    $c011: 0,
                    $c012: 134,
                    $c013: 0,
                    $c014: 0,
                    $c015: $fe,
                  },
              }
          checks:
            - id: carry-points
              title: 10 points more make 010000
              kind: text
              at: $07c7
              equals: '010000'
              after: 22
        - id: score-lost
          title: With the ball falling beside the paddle
          frames: 26
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 100, $c011: 0, $c012: 220, $c013: 0, $c014: 0, $c015: 2 },
              }
          checks:
            - id: lost-lives
              title: lives is 2
              kind: memory
              range: $c032
              equals: 2
              after: 26
            - id: lost-digit
              title: The status line says BALLS 2
              kind: text
              at: $07d1
              equals: balls 2
              after: 26
            - id: lost-state
              title: The next ball waits on the paddle
              kind: memory
              range: $c030
              equals: 0
              after: 26
        - id: score-over
          title: With one ball left, falling beside the paddle, and fire pressed in frames 34 and 35
          frames: 48
          input:
            - {
                frames: 10,
                set:
                  {
                    $c032: 1,
                    $c033: $50,
                    $c030: 1,
                    $c010: 100,
                    $c011: 0,
                    $c012: 220,
                    $c013: 0,
                    $c014: 0,
                    $c015: 2,
                  },
              }
            - { frames: 34-35, joy2: fire }
          checks:
            - id: over-state
              title: state becomes 2
              kind: memory
              range: $c030
              equals: 2
              every: 26-32
            - id: over-text
              title: GAME OVER is on row 12, from column 15
              kind: text
              at: $05ef
              equals: game over
              after: 30
            - id: over-ball
              title: The ball's sprite is off
              kind: sprite
              sprite: 0
              on: false
              after: 30
            - id: again-state
              title: After fire a new ball waits on the paddle
              kind: memory
              range: $c030
              equals: 0
              after: 48
            - id: again-lives
              title: lives is 3 again
              kind: memory
              range: $c032
              equals: 3
              after: 48
            - id: again-score
              title: The score is 0 again
              kind: text
              at: $07c7
              equals: '000000'
              after: 48
            - id: again-text
              title: GAME OVER is gone
              kind: memory
              range: $05ef-$05f7
              equals: $20
              after: 48
            - id: again-ball
              title: The ball's sprite is on
              kind: sprite
              sprite: 0
              on: true
              after: 48
      hints:
        - >-
          A subroutine for the points, one that shows the score, one for the balls. Then state 2,
          as the game over of lesson 8.5.
        - check: ten-points
          text: >-
            `sed`, `clc`, add the row's points to the lowest byte, `cld` (lesson 3.6). The points
            are bytes like `$10` and `$50`: decimal digits, not the number 10.
        - check: carry-points
          text: >-
            After the first add, `adc #0` to the second byte and to the third, all in decimal
            mode and without a `clc` in between.
        - check: status-score
          text: >-
            Row 24 starts at `$07C0`. One loop copies a line of 40 characters there and a 1 to
            `$DBC0` on.
        - check: lost-lives
          text: '`dec lives` where the ball is lost, then look at `lives`: 0 ends the game.'
        - check: again-state
          text: >-
            Fire is still held in the frame after the new game began. Only a new press may serve:
            keep the button of the frame before in a byte and compare.
        - check: again-text
          text: A new game draws the whole screen again, as at the start.
    - id: sound
      title: Sound
      description: |
        Three sounds on voice 1, with the driver of lesson 9.3: a short triangle wave when the
        ball bounces off a wall or the paddle, noise when a brick breaks, and a falling sawtooth
        when the ball is lost. Each ends by itself. The brief's table has the numbers.
      checks:
        - id: sound-volume
          title: The volume is 15
          kind: sid
          volume: 15
          after: 8
        - id: sound-quiet
          title: Nothing sounds while the ball waits
          kind: sid
          voice: 1
          sounding: false
          after: 30
      runs:
        - id: sound-brick
          title: With the ball put under the wall, flying up
          frames: 28
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 176, $c011: 0, $c012: 134, $c013: 0, $c014: 0, $c015: $fe },
              }
          checks:
            - id: brick-noise
              title: The brick breaks with noise
              kind: sid
              voice: 1
              waveform: noise
              gate: true
              sounding: true
              by: 10-16
            - id: brick-ends
              title: The noise ends
              kind: sid
              voice: 1
              gate: false
              sounding: false
              after: 28
        - id: sound-wall
          title: With the ball put at X 322, Y 160, flying right
          frames: 26
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 66, $c011: 1, $c012: 160, $c013: 2, $c014: 0, $c015: 2 },
              }
          checks:
            - id: wall-bounce
              title: The wall gives a triangle wave
              kind: sid
              voice: 1
              waveform: triangle
              gate: true
              sounding: true
              by: 10-17
            - id: wall-ends
              title: It ends
              kind: sid
              voice: 1
              gate: false
              sounding: false
              after: 26
        - id: sound-paddle
          title: With the ball falling onto the paddle
          frames: 18
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 176, $c011: 0, $c012: 212, $c013: 0, $c014: 0, $c015: 2 },
              }
          checks:
            - id: paddle-bounce
              title: So does the paddle
              kind: sid
              voice: 1
              waveform: triangle
              gate: true
              by: 10-17
        - id: sound-lost
          title: With the ball falling beside the paddle
          frames: 44
          input:
            - {
                frames: 10,
                set: { $c030: 1, $c010: 100, $c011: 0, $c012: 228, $c013: 0, $c014: 0, $c015: 2 },
              }
          checks:
            - id: lost-saw
              title: The lost ball gives a sawtooth wave, high at first
              kind: sid
              voice: 1
              waveform: sawtooth
              frequency: $1400-$1800
              gate: true
              by: 10-17
            - id: lost-falls
              title: It falls
              kind: sid
              voice: 1
              waveform: sawtooth
              frequency: $0800-$1000
              gate: true
              after: 25
            - id: lost-ends
              title: And ends
              kind: sid
              voice: 1
              gate: false
              sounding: false
              after: 44
      hints:
        - >-
          The project of lesson 9.3 did this for another game: `sfxinit` at the start, `sfxtick`
          once per frame in every state, `sfx` with the effect's number in X where something is
          hit.
        - check: brick-ends
          text: "`sfxtick` ends an effect. Call it from the interrupt, before the state's code."
        - check: wall-bounce
          text: >-
            Let `bouncex`, `bouncey` and the paddle's test report a hit in the carry flag, and
            play effect 0 after each when C is set.
        - check: lost-falls
          text: "The step is −1 per frame: `$FF` added to the frequency value's high byte."
    - id: levels
      title: Title, levels, speed
      description: |
        A game starts with two white lines on the playfield: BREAKOUT on row 11 from column 16,
        PRESS FIRE on row 13 from column 15. They go when fire serves the ball. The status line
        says LEVEL from column 30, with the level's last digit in column 36. When the last brick
        is gone, `level` counts up, the next wall is drawn and the ball waits on the paddle again.
        Odd levels have the first wall, even levels the second. From level 2 on, the ball is
        served with `dy` −3.
      checks:
        - id: title-name
          title: BREAKOUT is on row 11, from column 16
          kind: text
          at: $05c8
          equals: breakout
          after: 8
        - id: title-fire
          title: PRESS FIRE is on row 13, from column 15
          kind: text
          at: $0617
          equals: press fire
          after: 8
        - id: title-level
          title: The status line says LEVEL 1
          kind: text
          at: $07de
          equals: level 1
          after: 8
        - id: title-byte
          title: level is 1
          kind: memory
          range: $c036
          equals: 1
          after: 8
      runs:
        - id: levels-serve
          title: With fire pressed in frames 8 and 9
          frames: 20
          input:
            - { frames: 8-9, joy2: fire }
          checks:
            - id: serve-name
              title: BREAKOUT is gone
              kind: memory
              range: $05c8-$05cf
              equals: $20
              after: 16
            - id: serve-fire
              title: So is PRESS FIRE
              kind: memory
              range: $0617-$0620
              equals: $20
              after: 16
        - id: levels-next
          title: With left set to 1, the ball under a brick, and fire pressed in frames 34 and 35
          frames: 52
          input:
            - {
                frames: 10,
                set:
                  {
                    $04f8: $20,
                    $04f9: $20,
                    $04fa: $20,
                    $04fb: $20,
                    $c023: 1,
                    $c030: 1,
                    $c010: 176,
                    $c011: 0,
                    $c012: 134,
                    $c013: 0,
                    $c014: 0,
                    $c015: $fe,
                  },
              }
            - { frames: 34-35, joy2: fire }
          checks:
            - id: next-level
              title: level is 2
              kind: memory
              range: $c036
              equals: 2
              after: 28
            - id: next-digit
              title: The status line says LEVEL 2
              kind: text
              at: $07de
              equals: level 2
              after: 28
            - id: next-count
              title: left is 32
              kind: memory
              range: $c023
              equals: 32
              after: 28
            - id: next-there
              title: Row 6 starts with a brick
              kind: memory
              range: $04f4-$04f7
              equals: [$40, $41, $41, $42]
              after: 28
            - id: next-gap
              title: And the gap after it stays empty
              kind: memory
              range: $04f8-$04fb
              equals: $20
              after: 28
            - id: next-waits
              title: The ball waits on the paddle
              kind: sprite
              sprite: 0
              x: 176
              y: 218
              every: 24-32
            - id: next-faster
              title: Served, it flies 3 pixels up per frame
              kind: sprite-moves
              sprite: 0
              dx: 2
              dy: -3
              every: 39-52
        - id: levels-again
          title: With one ball left on level 2, falling, and fire pressed in frames 34 and 35
          frames: 48
          input:
            - {
                frames: 10,
                set:
                  {
                    $c036: 2,
                    $c032: 1,
                    $c030: 1,
                    $c010: 100,
                    $c011: 0,
                    $c012: 220,
                    $c013: 0,
                    $c014: 0,
                    $c015: 2,
                  },
              }
            - { frames: 34-35, joy2: fire }
          checks:
            - id: again-level
              title: The new game starts at level 1
              kind: text
              at: $07de
              equals: level 1
              after: 48
            - id: again-title
              title: With the title
              kind: text
              at: $05c8
              equals: breakout
              after: 48
            - id: again-wall
              title: And the first wall, 40 bricks
              kind: count
              range: $04c8-$058f
              values: $40
              min: 40
              max: 40
              after: 48
      hints:
        - >-
          The title belongs to state 0: `newgame` writes it, and serving the ball rubs it out. A
          second table for the second wall, and `wall` picks the table by bit 0 of `level`.
        - check: next-level
          text: >-
            Where `left` reaches 0: add 1 to `level`, draw the wall, show the level, and store 0 in
            `state`. The next frame puts the ball on the paddle.
        - check: next-count
          text: >-
            `wall` starts `left` at 0 and counts the bricks it draws. A 0 in the table is a gap.
        - check: next-faster
          text: 'When serving: `lda level`, `cmp #2`. C set means `dy` is `$FD`, else `$FE`.'
        - check: again-level
          text: A new game stores 1 in `level` before it draws the wall.

review:
  - id: ahead
    question: >-
      The ball is 8 pixels high and flies down. Its Y is 82. Which screen line, counted from the
      top of row 0, is just under it?
    answer: 40
  - id: edge
    question: >-
      Game over waits for fire, and the new game's state 0 waits for fire too. Why does the game
      compare the button with the frame before?
    choices:
      - one press would otherwise do both
      - the joystick is slow to read
      - the KERNAL clears the button
    answer: one press would otherwise do both
  - id: bcd
    question: >-
      In decimal mode, `$90` + `$10` gives `$00` in A. What does the carry flag hold?
    answer: 1
  - id: odd
    question: 'What does `and #%00000001` leave in A when A holds the level 6?'
    answer: 0
---

This is the last one, and it is yours. There is no starter code: `main.asm` holds the program's
address and nothing else. The brief says what the game does, and each milestone below has tests
that run when you press **Assemble & run**. How the program does it is up to you.

You have written every part of it before. Copy from your own programs, or from the lessons':

| Part                                  | Lessons    |
| ------------------------------------- | ---------- |
| `plot`, `clear`, `field`              | 4.5        |
| the paddle                            | 5.4, 8.4   |
| the ball, its walls                   | 6.4, 9.3   |
| the raster interrupt                  | 7.2, 7.3   |
| cells, bricks, characters, the states | 8.1 to 8.5 |
| a score in decimal                    | 3.6        |
| the sound driver                      | 9.3        |

Click the C64 screen to play: the arrow keys are the joystick, SPACE or Ctrl is fire.

## The rules

- The ball waits on the paddle, and moves with it, until you press fire.
- It bounces off the top wall, the side walls, the bricks and the paddle. There is no bottom
  wall: a ball that falls past the paddle is lost.
- A brick that is hit goes away and gives points.
- You have three balls. After the last one the game is over, and fire starts a new one.
- One press of fire does one thing. The press that starts a new game does not also serve its
  first ball: that takes a new press.
- When all bricks are gone, the next level begins, with another wall and a faster ball.

## The screen

The border and the background are black.

| Rows    | What                                                 |
| ------- | ---------------------------------------------------- |
| 0       | the top wall, `$A0`, light grey                      |
| 1 to 23 | the side walls, `$A0`, in columns 0 and 39           |
| 5 to 9  | the bricks                                           |
| 22      | the paddle: `$43`, `$A0`, `$A0`, `$A0`, `$44`, white |
| 24      | the status line, white                               |

The status line:

```
 SCORE 000000    BALLS 3      LEVEL 1
```

A brick is four cells, `$40`, `$41`, `$41`, `$42`. In the C64's own characters these are lines
and shapes. Make your own set, as in lesson 8.4, and they are bricks. The tests look at the
codes only, so what the characters look like is your choice.

## The walls

A wall has eight bricks per row, at columns 4, 8, 12 … 32. `x` is a brick, `.` a gap:

| Row | Colour    | Points | Odd levels | Even levels |
| --- | --------- | ------ | ---------- | ----------- |
| 5   | 2, red    | 50     | `xxxxxxxx` | `xxxxxxxx`  |
| 6   | 8, orange | 40     | `xxxxxxxx` | `x.x.x.x.`  |
| 7   | 7, yellow | 30     | `xxxxxxxx` | `xxxxxxxx`  |
| 8   | 5, green  | 20     | `xxxxxxxx` | `.x.x.x.x`  |
| 9   | 3, cyan   | 10     | `xxxxxxxx` | `xxxxxxxx`  |

## The cell ahead

Module 8 asked for the cell under the middle of the ball, so the ball sank into a brick before
it turned. This game asks for the cell the ball is about to enter. The column is the one of
lesson 8.1:

```
col = (X + 4 - 24) / 8
```

The row depends on the direction. Flying up, it is the line over the ball that counts; flying
down, the line under it:

```
up:   row = (Y - 1 - 50) / 8
down: row = (Y + 8 - 50) / 8
```

`$40` to `$42` in that cell is a brick. The ball turns `dy` round, also when it comes from the
side.

## The ball and the paddle

Flying down, the cell ahead is on row 22 while Y is 218 to 225. If it is not a space there, the
paddle is under the ball. `dy` turns round, and the paddle's cell sets `dx`:

| `col` − `paddle` | 0   | 1   | 2              | 3   | 4   |
| ---------------- | --- | --- | -------------- | --- | --- |
| `dx`             | −3  | −2  | stays as it is | +2  | +3  |

So you can aim. One trap: at a side wall, the paddle can send the ball towards the wall it already
touches. A wall turns the ball only when the ball flies towards it.

## The sounds

| Effect | When                     | Waveform | High byte | Frames | Step per frame |
| ------ | ------------------------ | -------- | --------- | ------ | -------------- |
| bounce | the walls and the paddle | triangle | `$20`     | 3      | 0              |
| brick  | a brick breaks           | noise    | `$28`     | 6      | −4             |
| lost   | the ball is lost         | sawtooth | `$18`     | 20     | −1             |

Change them when the tests have passed. They are a start, not a rule.

## The memory map

The tests read these bytes, and some store to them to put the ball somewhere or to leave one
ball or one brick. So these addresses are fixed. Everything else is up to you: `$C040` and up is
free.

| Name     | Address           | What                                                         |
| -------- | ----------------- | ------------------------------------------------------------ |
| `paddle` | `$C000`           | the column of the paddle's left end                          |
| `ballx`  | `$C010`           | the ball's X, its low 8 bits                                 |
| `ballxh` | `$C011`           | the ball's X, bit 8                                          |
| `bally`  | `$C012`           | the ball's Y                                                 |
| `dx`     | `$C013`           | X velocity, low byte                                         |
| `dxh`    | `$C014`           | X velocity, high byte                                        |
| `dy`     | `$C015`           | Y velocity                                                   |
| `left`   | `$C023`           | bricks left                                                  |
| `tick`   | `$C02F`           | counts the frames                                            |
| `state`  | `$C030`           | 0 the ball waits, 1 it flies, 2 game over                    |
| `lives`  | `$C032`           | balls left                                                   |
| `score`  | `$C033` – `$C035` | two decimal digits per byte, the lowest two in `$C033`       |
| `level`  | `$C036`           | the level, from 1; in decimal, or level 10 has no last digit |

## Files

One file works, and several are easier to find your way in. Add them with **+** and include them
at the end of `main.asm`. The reference solution has `screen.asm`, `paddle.asm`, `ball.asm`,
`bricks.asm`, `score.asm`, `sound.asm` and `pictures.asm`. The last one sets its own address,
`$2000`, so it is included last. Draw the ball in the **Sprites** tab and the characters in the
**Characters** tab, and insert them.

## One frame

Everything happens in the interrupt, once per frame, in this order:

1. Store 1 to `$D019`. Count `tick`. Let the sound driver end what has to end.
2. Write the ball's sprite registers from `ballx`, `ballxh` and `bally`.
3. Move the paddle.
4. Do what the state asks for. While the ball flies: move it, look whether it is lost, then the
   side walls, the top wall, the paddle, the bricks.

Watch the **Raster** tab: one frame's work has to end before the next interrupt. Only
starting a new game, which draws everything, may take longer.

When all seven milestones have passed, **Export** gives you `breakout.prg`. It needs nothing
from this app: load it into another emulator, such as VICE, or onto a real C64, and type RUN.
