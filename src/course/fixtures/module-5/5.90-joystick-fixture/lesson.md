---
title: A ball moved with the joystick (test fixture)
exercises:
  run:
    starter: mover.asm
    keys: joystick
    stop: frames
    frames: 40
    checks:
      - id: ball-drawn
        title: The ball starts in the middle of row 12
        kind: memory
        range: $05f4
        equals: $51
        after: 2
    runs:
      - id: left
        title: With the joystick held left for 10 frames
        input:
          - { frames: 5-14, joy2: left }
        checks:
          - id: left-steps
            title: The ball moves one column left per frame
            kind: change
            address: $fb
            amount: -1
            every: 6-14
          - id: left-stops
            title: It stops when the joystick is let go
            kind: change
            address: $fb
            amount: 0
            every: 16-40
          - id: left-shown
            title: The ball is drawn where it is
            kind: memory
            range: $05ea
            equals: $51
            after: 20
      - id: right
        title: With the joystick held right for 10 frames
        input:
          - { frames: 5-14, joy2: right }
        checks:
          - id: right-steps
            title: The ball moves one column right per frame
            kind: change
            address: $fb
            amount: 1
            every: 6-14
      - id: wall
        title: With the joystick held left for 30 frames
        input:
          - { frames: 1-, joy2: left }
        checks:
          - id: wall-stops
            title: The ball stops at the left edge
            kind: memory
            range: $fb
            equals: 0
            every: 25-40
      - id: still
        title: With nothing pressed
        checks:
          - id: still-stays
            title: The ball stays where it is
            kind: change
            address: $fb
            amount: 0
            every: 2-40
  make:
    starter: mover-start.asm
    keys: joystick
    solution: mover.asm
    stop: frames
    frames: 30
    checks:
      - id: uses-dc00
        title: The program reads joystick 2
        kind: uses
        instruction: lda
    runs:
      - id: right
        title: With the joystick held right for 10 frames
        input:
          - { frames: 5-14, joy2: right }
        checks:
          - id: make-right
            title: The ball moves one column right per frame
            kind: change
            address: $fb
            amount: 1
            every: 6-14
      - id: right-wall
        title: With the joystick held right for 30 frames
        input:
          - { frames: 1-, joy2: right }
        checks:
          - id: make-wall
            title: The ball stops at the right edge
            kind: memory
            range: $fb
            equals: 39
            after: 30
    hints:
      - check: make-right
        text: Copy the test for left and change the bit you look at.
---

## Run

A test fixture for scripted runs (T-070), not a lesson of the course. Hold the joystick left or
right and watch the ball.

## Make

Make the ball move right as well.
