---
title: The keyboard

predictions:
  - id: dc01
    question: With no key held, what does `lda $dc01` load? Answer in hex.
    answer: $FF
    measure: { kind: memory, address: $dc01 }
    explain: >-
      Every key of line 7 is up, so all eight bits are 1.
  - id: ball
    question: 'With no key held, how many times does `lda #$51` (line 17) run?'
    answer: 0
    measure: { kind: executions, line: 17 }
    explain: >-
      `and #%00010000` leaves `%00010000`, so `bne notheld` jumps over it every frame.

exercises:
  run:
    starter: space.asm
    library: [plot.asm]
    stop: frames
    frames: 30
    runs:
      - id: space
        title: With SPACE held for 10 frames
        input:
          - { frames: 5-14, keys: space }
        checks:
          - id: ball
            title: The ball is there while SPACE is held
            kind: memory
            range: $05f4
            equals: $51
            every: 6-14
          - id: gone
            title: It is gone when SPACE is let go
            kind: memory
            range: $05f4
            equals: $20
            every: 17-30
      - id: still
        title: With no key held
        checks:
          - id: none
            title: There is no ball
            kind: memory
            range: $05f4
            equals: $20
            every: 2-30

  modify:
    solution: q.asm
    library: [plot.asm]
    stop: frames
    frames: 25
    runs:
      - id: q
        title: With Q held for 10 frames
        input:
          - { frames: 5-14, keys: q }
        checks:
          - id: q-ball
            title: The ball is there while Q is held
            kind: memory
            range: $05f4
            equals: $51
            every: 6-14
          - id: q-gone
            title: It is gone when Q is let go
            kind: memory
            range: $05f4
            equals: $20
            every: 17-25
      - id: space
        title: With SPACE held for 10 frames
        input:
          - { frames: 5-14, keys: space }
        checks:
          - id: no-space
            title: SPACE shows no ball any more
            kind: memory
            range: $05f4
            equals: $20
            every: 2-25
    hints:
      - >-
        Q is in the same line as SPACE, line 7, so `$DC00` stays as it is. Only the bit changes:
        Q is bit 6 of `$DC01`.
      - check: q-ball
        text: >-
          Change the mask of `and` to `%01000000`, bit 6.

  make:
    starter: zx.asm
    solution: zx-solution.asm
    library: [plot.asm]
    stop: frames
    frames: 25
    runs:
      - id: z
        title: With Z held for 10 frames
        input:
          - { frames: 5-14, keys: z }
        checks:
          - id: z-steps
            title: The ball moves one column left per frame
            kind: change
            address: $c000
            amount: -1
            every: 6-14
          - id: z-stops
            title: It stops when Z is let go
            kind: change
            address: $c000
            amount: 0
            every: 17-25
          - id: one-ball
            title: There is one ball on row 12, where the ball is
            kind: count
            range: $05e0-$0607
            values: $51
            min: 1
            max: 1
            every: 3-25
      - id: x
        title: With X held for 10 frames
        input:
          - { frames: 5-14, keys: x }
        checks:
          - id: x-steps
            title: The ball moves one column right per frame
            kind: change
            address: $c000
            amount: 1
            every: 6-14
      - id: wall
        title: With Z held all the time
        input:
          - { frames: 1-, keys: z }
        checks:
          - id: wall-stops
            title: The ball stops at the left edge
            kind: memory
            range: $c000
            equals: 0
            every: 24-25
      - id: right-wall
        title: With X held all the time
        input:
          - { frames: 1-, keys: x }
        checks:
          - id: right-wall-stops
            title: The ball stops at the right edge
            kind: memory
            range: $c000
            equals: 39
            every: 24-25
      - id: still
        title: With no key held
        checks:
          - id: still-stays
            title: The ball stays where it is
            kind: change
            address: $c000
            amount: 0
            every: 2-25
    hints:
      - >-
        Two tests, like the joystick tests of lesson 5.2, between rubbing out and drawing. Each
        selects its line in `$DC00` first: Z is line 1 (`%11111101`), bit 4; X is line 2
        (`%11111011`), bit 7.
      - check: z-steps
        text: >-
          `lda #%11111101`, `sta $dc00`, `lda $dc01`, `and #%00010000`, `bne` past the move. Put a
          breakpoint on your `and`, type `a = $ef` into **Stop at breakpoints only when**, and
          hold Z on the C64 screen: the C64 should stop.
      - check: x-steps
        text: >-
          X needs its own line: store `%11111011` into `$DC00` before you read `$DC01` again. Bit 7
          is `%10000000`.
      - check: wall-stops
        text: >-
          Before `dex`, `cpx #0` and `beq` past it, as in lesson 5.2.
      - check: right-wall-stops
        text: >-
          Before `inx`, `cpx #39` and `beq` past it, as in lesson 5.2.

quiz:
  recall:
    - id: left-held
      question: Joystick 2 is held left. What is bit 2 of `$DC00`?
      answer: 0
    - id: once
      question: How many times per frame does a loop that calls `wait` once run?
      answer: 1

review:
  - id: keys-read
    question: Which address reads the keys of the selected keyboard line?
    answer: $dc01
  - id: keys-select
    question: Which address selects the keyboard line?
    answer: $dc00
  - id: line7
    question: What do you store into `$DC00` to select line 7 of the keyboard? Answer in binary.
    answer: '%01111111'
    notation: binary
  - id: space-bit
    question: In line 7, which bit of `$DC01` is SPACE?
    answer: 4
  - id: key-held
    question: While a key is held, its bit in `$DC01` is …
    choices: ['0', '1']
    answer: '0'
  - id: getin
    question: >-
      Why does `GETIN` (`$FFE4`) find no key in a program that started with `sei`?
    choices:
      - The KERNAL's interrupt fills its buffer, and sei stops it
      - GETIN only works in BASIC
    answer: The KERNAL's interrupt fills its buffer, and sei stops it

introduces:
  addresses: [$dc01]
---

## Recall

From lessons 5.1 and 5.2.

## Learn

### 64 keys in 8 lines

The keyboard is wired as 8 lines of 8 keys, to the same chip that reads the joystick. To read a
line, the program clears that line's bit in `$DC00`. Then `$DC01` holds the line's eight keys, one
bit each, and as with the joystick a bit is **0 while its key is held**.

| Key   | `$DC00`     | Bit |
| ----- | ----------- | --- |
| SPACE | `%01111111` | 4   |
| Q     | `%01111111` | 6   |
| Z     | `%11111101` | 4   |
| X     | `%11111011` | 7   |
| A     | `%11111101` | 2   |
| D     | `%11111011` | 2   |

SPACE and Q are in line 7, Z and A in line 1, X and D in line 2 (the KERNAL's own key table at
`$EB81` lists them in this order, line by line; "Mapping the Commodore 64", location 56321).

```
lda #%01111111  ; line 7
sta $dc00       ; select it
lda $dc01       ; its 8 keys
and #%00010000  ; bit 4: SPACE
bne notheld     ; 1: not held
```

### Why not GETIN

The KERNAL has a routine that BASIC uses for keys, `GETIN` at `$FFE4`: each call hands over the
next key from a buffer. A game cannot use it here, for two reasons. The buffer is filled by the
KERNAL's interrupt, and the frame loop turned that off with `sei`, so `GETIN` finds nothing. And
it reports a key once, when it is pressed, not every frame while it is held, which is what a
paddle needs. Reading the lines yourself answers the question "is it held now?", every frame.

### Keys in this app

This lesson uses the C64 keyboard: the **Keys** menu above the C64 screen says **C64 keyboard**.
Click the C64 screen, and the keys you press are the C64's keys.

## Predict

Read the program. The predictions are about a run in which no key is touched.

## Run

Press **Assemble & run**, click the C64 screen and hold SPACE: a ball appears in the middle of the
screen. Let go and it disappears.

Put a breakpoint on `and #%00010000` (line 15), type `a = $ef` into **Stop at breakpoints only
when** and press **Assemble & run**. Click the C64 screen and press SPACE: the C64 stops with A =
`$EF`, `%11101111`, bit 4 cleared. Empty the field and remove the breakpoint.

## Modify

Change the program so that the ball shows while Q is held, instead of SPACE.

## Make

Move the ball along row 12 with the keys: Z moves it one column left per frame, X one column right,
and it stops at the edges. `col` (`$C000`) holds its column.
