---
title: A paddle project (test fixture)
project:
  starter: main.asm
  files: [paddle.asm]
  library: [names.asm]
  export: paddle.prg
  keys: joystick
  stop: frames
  frames: 20
  milestones:
    - id: frame-loop
      title: A frame loop
      description: |
        Make the border red, then wait for raster line 250 once per frame, forever. The program
        never returns to BASIC.
      checks:
        - id: red
          title: The border is red, and the program is still running at frame 20
          kind: memory
          range: $d020
          equals: 2
          after: 20
      hints:
        - check: red
          text: Wait for `RASTER` to reach 250, then for it to leave 250, then `jmp` back.
    - id: draw
      title: Draw the paddle
      description: |
        Start the paddle at column 18 (`pos`) and draw it every frame in `paddle.asm`: three
        reverse spaces (`$a0`) on row 24, from column `pos`.
      checks:
        - id: pos
          title: The paddle starts at column 18
          kind: memory
          range: $fb
          equals: 18
          after: 2
        - id: drawn
          title: The paddle is three cells wide, at columns 18 to 20 of row 24
          kind: memory
          range: $07d2-$07d4
          equals: $a0
          after: 2
      hints:
        - Write a subroutine `draw` in `paddle.asm` and `jsr draw` once per frame.
    - id: move
      title: The paddle follows the joystick
      description: |
        Move the paddle one column per frame while joystick 2 is held left or right, between
        columns 0 and 37. Erase it before you move it.
      runs:
        - id: left
          title: With the joystick held left for 10 frames
          frames: 30
          input:
            - { frames: 5-14, joy2: left }
          checks:
            - id: left-steps
              title: The paddle moves one column left per frame
              kind: change
              address: $fb
              amount: -1
              every: 6-14
            - id: left-drawn
              title: It is drawn at columns 8 to 10, and erased where it was
              kind: memory
              range: $07c8-$07d4
              equals: [$a0, $a0, $a0, $20, $20, $20, $20, $20, $20, $20, $20, $20, $20]
              after: 20
        - id: right
          title: With the joystick held right for 30 frames
          frames: 40
          input:
            - { frames: 1-, joy2: right }
          checks:
            - id: right-wall
              title: The paddle stops at column 37
              kind: memory
              range: $fb
              equals: 37
              every: 25-40
---

Build a paddle at the bottom of the screen that follows joystick 2.

## Files

- `main.asm` starts the program and runs the frame loop.
- `paddle.asm` draws and moves the paddle.
- `names.asm` (read-only) names the addresses: `BORDER`, `RASTER`, `JOY2`, `ROW` (row 24 of the
  screen) and `pos` ($fb, the paddle's column).
