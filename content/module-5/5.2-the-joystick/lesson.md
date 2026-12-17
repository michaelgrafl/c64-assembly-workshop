---
title: The joystick

predictions:
  - id: dc00
    question: With nothing held, what does `lda $dc00` load? Answer in hex.
    answer: $7F
    measure: { kind: memory, address: $dc00 }
    explain: >-
      `$7F` is `%01111111`. Bits 0 to 4 are 1: no direction and no fire button is held. Bit 7 is 0
      because the KERNAL uses the same port to read the keyboard (lesson 5.3) and left it that way.
      Bits 5 to 7 are not the joystick, which is why the program looks at one bit at a time with
      `and`.
  - id: col
    question: With nothing held, what is in `col` after the run?
    answer: 20
    measure: { kind: memory, address: $c000 }
    explain: Nothing held, nothing moves. The ball stays where it started.
  - id: dex
    question: With nothing held, how many times does `dex` run?
    answer: 0
    measure: { kind: executions, line: 23 }
    explain: >-
      `and #%00000100` leaves `%00000100`, not 0, so `bne notleft` always jumps over the move.

exercises:
  run:
    starter: stick.asm
    library: [plot.asm]
    keys: joystick
    stop: frames
    frames: 40
    checks:
      - id: drawn
        title: The ball starts in the middle of row 12
        kind: memory
        range: $05f4
        equals: $51
        after: 3
    runs:
      - id: left
        title: With the joystick held left for 10 frames
        input:
          - { frames: 5-14, joy2: left }
        checks:
          - id: left-steps
            title: The ball moves one column left per frame
            kind: change
            address: $c000
            amount: -1
            every: 6-14
          - id: left-stops
            title: It stops when the joystick is let go
            kind: change
            address: $c000
            amount: 0
            every: 16-40
          - id: left-shown
            title: The ball is drawn where it is, and only there
            kind: count
            range: $05e0-$0607
            values: $51
            min: 1
            max: 1
            every: 3-40
      - id: right
        title: With the joystick held right for 10 frames
        input:
          - { frames: 5-14, joy2: right }
        checks:
          - id: right-steps
            title: The ball moves one column right per frame
            kind: change
            address: $c000
            amount: 1
            every: 6-14
      - id: wall
        title: With the joystick held left all the time
        input:
          - { frames: 1-, joy2: left }
        checks:
          - id: wall-stops
            title: The ball stops at the left edge
            kind: memory
            range: $c000
            equals: 0
            every: 25-40
      - id: still
        title: With nothing held
        checks:
          - id: still-stays
            title: The ball stays where it is
            kind: change
            address: $c000
            amount: 0
            every: 2-40

  modify:
    solution: stick4.asm
    library: [plot.asm]
    keys: joystick
    stop: frames
    frames: 25
    runs:
      - id: up
        title: With the joystick held up for 5 frames
        input:
          - { frames: 5-9, joy2: up }
        checks:
          - id: up-steps
            title: The ball moves one row up per frame
            kind: change
            address: $c001
            amount: -1
            every: 6-9
          - id: up-stops
            title: It stops when the joystick is let go
            kind: change
            address: $c001
            amount: 0
            every: 11-25
          - id: one-ball
            title: There is one ball on the screen, where the ball is
            kind: count
            range: $0400-$07e7
            values: $51
            min: 1
            max: 1
            every: 4-25
      - id: down
        title: With the joystick held down for 5 frames
        input:
          - { frames: 5-9, joy2: down }
        checks:
          - id: down-steps
            title: The ball moves one row down per frame
            kind: change
            address: $c001
            amount: 1
            every: 6-9
      - id: top
        title: With the joystick held up all the time
        input:
          - { frames: 1-, joy2: up }
        checks:
          - id: top-stops
            title: The ball stops at row 0
            kind: memory
            range: $c001
            equals: 0
            every: 18-25
      - id: bottom
        title: With the joystick held down all the time
        input:
          - { frames: 1-, joy2: down }
        checks:
          - id: bottom-stops
            title: The ball stops at row 24
            kind: memory
            range: $c001
            equals: 24
            every: 18-25
      - id: left
        title: With the joystick held left for 5 frames
        input:
          - { frames: 5-9, joy2: left }
        checks:
          - id: left-steps
            title: Left still moves the ball one column per frame
            kind: change
            address: $c000
            amount: -1
            every: 6-9
          - id: left-row
            title: and it stays on row 12
            kind: memory
            range: $c001
            equals: 12
            every: 4-25
    hints:
      - >-
        Keep the row in `row` (`$C001`) like the column: set it to 12 at the start, load it into Y
        at the top of the loop before the ball is rubbed out, and store Y back with `sty row` before
        it is drawn. Up is bit 0 and down is bit 1.
      - check: up-steps
        text: >-
          Copy the test for left and change it: `and #%00000001`, `cpy #0`, `dey`. Put a breakpoint
          on your `dey` and hold ↑ on the C64 screen: the C64 should stop there.
      - check: one-ball
        text: >-
          The ball must be rubbed out where it was: load Y from `row` before the first `jsr plot`,
          and store Y into `row` after moving.
      - check: top-stops
        text: >-
          Before `dey`, compare Y with 0 (`cpy #0`) and jump over the `dey` when it is equal, as the
          program does for X.
      - check: bottom-stops
        text: >-
          Before `iny`, `cpy #24` and `beq` past it. Row 24 is the last row of the screen.

  make:
    starter: fire.asm
    solution: fire-solution.asm
    library: [plot.asm]
    keys: joystick
    stop: frames
    frames: 25
    runs:
      - id: fire
        title: With the fire button held for 10 frames
        input:
          - { frames: 5-14, joy2: fire }
        checks:
          - id: yellow
            title: The ball is yellow while fire is held
            kind: memory
            range: $d9f4
            equals: 7
            every: 6-14
          - id: white-again
            title: It is white again when fire is let go
            kind: memory
            range: $d9f4
            equals: 1
            every: 16-25
      - id: still
        title: With nothing held
        checks:
          - id: white
            title: The ball is white
            kind: memory
            range: $d9f4
            equals: 1
            every: 3-25
      - id: left
        title: With the joystick held left for 5 frames
        input:
          - { frames: 5-9, joy2: left }
        checks:
          - id: left-steps
            title: The ball still moves left one column per frame
            kind: change
            address: $c000
            amount: -1
            every: 6-9
    hints:
      - >-
        `plot` takes the colour from `$02`. Before the ball is drawn, read the fire button (bit 4
        of `$DC00`) and store 7 or 1 into `$02`.
      - check: yellow
        text: >-
          `lda $dc00`, `and #%00010000`: A is 0 while fire is held. Then `bne` to the code that
          stores 1 into `$02`, and let the other path store 7. On the C64 screen, SPACE or Ctrl
          is the fire button.
      - check: white-again
        text: >-
          Both paths must store a colour into `$02`, every frame: the yellow one when fire is held,
          the white one when it is not. A `jmp` after the yellow store keeps it from running into
          the white one.

quiz:
  recall:
    - id: and-mask
      question: 'A holds `%01111011`. What does `and #%00000100` leave in A?'
      answer: 0
    - id: wait-line
      question: Which line does `wait` of lesson 5.1 wait for?
      answer: 250

review:
  - id: joy2
    question: Which address reads joystick 2?
    answer: $dc00
  - id: left-bit
    question: Which bit of `$DC00` is joystick 2's left?
    answer: 2
  - id: fire-bit
    question: Which bit of `$DC00` is joystick 2's fire button?
    answer: 4
  - id: held
    question: While a direction is held, its bit in `$DC00` is …
    choices: ['0', '1']
    answer: '0'
  - id: up-and
    question: >-
      Joystick 2 is held up and nothing else. What does `lda $dc00` followed by
      `and #%00000001` leave in A?
    answer: 0
  - id: right-mask
    question: Which mask, used with `and`, keeps only the bit for right?
    answer: '%00001000'

introduces:
  addresses: [$dc00]
---

## Recall

From lessons 3.4 and 5.1.

## Learn

### Five switches

A joystick is five switches: up, down, left, right and the fire button. The C64 reads joystick 2
in `$DC00`, one bit per switch ("Mapping the Commodore 64", S. Leemon, location 56320):

| Bit | Switch |
| --- | ------ |
| 0   | up     |
| 1   | down   |
| 2   | left   |
| 3   | right  |
| 4   | fire   |

A bit is **0 while its switch is held** and 1 when it is not. Up and left together, a diagonal,
clear bits 0 and 2 at once. The other bits of `$DC00` are not the joystick.

### One bit at a time

`and` (lesson 3.4) keeps the bit you ask for and clears the rest:

```
lda $dc00
and #%00000100  ; bit 2: left
bne notleft     ; 1: not held
dex             ; held: move
notleft:
```

If left is held, bit 2 is 0, `and` leaves 0, Z is set and `bne` does not branch. If it is not
held, `and` leaves `%00000100`, and `bne` jumps over the move.

### Held, not pressed

The program reads the joystick once per frame. While you hold left, every frame finds bit 2 at 0,
and the ball moves one column every frame, 50 columns a second. When you let go, it stops.

### The joystick in this app

The C64 has no joystick here, so your keyboard plays one. Click the C64 screen first: keys go to
the C64 only while its screen has focus. Then the arrow keys are joystick 2, and SPACE or Ctrl is
the fire button. The line under the C64 screen says so, and the **Keys** menu above it switches
back to the C64 keyboard.

## Predict

Read the program. The predictions are about a run in which nobody touches the joystick.

## Run

Press **Assemble & run**, click the C64 screen and hold ← and →: the ball moves along row 12 and
stops at the edges.

Put a breakpoint on `and #%00000100` (line 19), type `a = $7b` into **Stop at breakpoints only
when** and press **Assemble & run**. Nothing stops yet: A is `$7F` every frame. Click the C64 screen
and press ←: the C64 stops with A = `$7B`, `%01111011`, bit 2 cleared. Press **Step**: A is `$00`
and Z is set, so `bne notleft` will not branch. Step on to `dex`. Empty the field and remove the
breakpoint.

## Modify

Let the ball move up and down too, one row per frame, and stop at row 0 and row 24. Keep the row in
`row` (`$C001`), as the column is kept in `col`.

## Make

Make the ball yellow (7) while the fire button is held, and white (1) again when it is let go.
