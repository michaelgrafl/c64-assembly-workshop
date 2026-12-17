---
title: Velocity

predictions:
  - id: dy
    question: What is in `dy` (`$C015`) while the program runs? Answer in hex.
    answer: $FF
    measure: { kind: memory, address: $c015 }
    explain: >-
      −1 in a byte is `$FF`: 256 − 1. Adding `$FF` to `bally` takes 1 away, so the ball goes up one
      pixel per frame.
  - id: bally
    question: The run lasts 100 frames. What is in `bally` (`$C012`) at the end?
    answer: 121
    measure: { kind: memory, address: $c012 }
    explain: >-
      Y starts at 220 and the loop adds −1 once per frame. The first pass comes in frame 2, so by
      the end of frame 100 it has run 99 times: 220 − 99 = 121.
  - id: ballxh
    question: And `ballxh` (`$C011`)?
    answer: 1
    measure: { kind: memory, address: $c011 }
    explain: >-
      X goes from 100 up by 2 per frame, 99 times: 298, past 255. The carry out of the low byte
      went into `ballxh`.

exercises:
  run:
    starter: fly.asm
    library: [plot.asm]
    stop: frames
    frames: 100
    checks:
      - id: moves
        title: The ball moves 2 pixels right and 1 up per frame
        kind: sprite-moves
        sprite: 0
        dx: 2
        dy: -1
        every: 3-100
      - id: shown
        title: Sprite 0 is the white ball, on
        kind: sprite
        sprite: 0
        on: true
        colour: 1
        data: $2000
        after: 3

  modify:
    solution: fly-left.asm
    library: [plot.asm]
    stop: frames
    frames: 60
    checks:
      - id: moves
        title: The ball moves 1 pixel left and 2 up per frame
        kind: sprite-moves
        sprite: 0
        dx: -1
        dy: -2
        every: 3-60
      - id: start
        title: It starts at X 100, Y 220
        kind: sprite
        sprite: 0
        x: 100
        y: 220
        after: 2
    hints:
      - >-
        Change only the velocity: `dx` and `dxh` together are −1, and `dy` is −2.
      - check: moves
        text: >-
          −1 in 16 bits is `$FFFF`: `dx` = `$FF` and `dxh` = `$FF`. With `dxh` = 0 the ball moves
          255 pixels right instead. −2 in a byte is `$FE`.

  make:
    starter: bounce.asm
    solution: bounce-solution.asm
    library: [plot.asm]
    stop: frames
    frames: 165
    checks:
      - id: down
        title: First the ball moves 1 right and 2 down per frame
        kind: sprite-moves
        sprite: 0
        dx: 1
        dy: 2
        every: 3-45
      - id: bottom
        title: It gets to Y 242, the bottom row
        kind: sprite
        sprite: 0
        y: 242
        by: 40-55
      - id: up
        title: Then it moves 1 right and 2 up per frame
        kind: sprite-moves
        sprite: 0
        dx: 1
        dy: -2
        every: 52-140
      - id: top
        title: It gets to Y 50, the top row
        kind: sprite
        sprite: 0
        y: 50
        by: 135-150
      - id: again
        title: Then it moves down again
        kind: sprite-moves
        sprite: 0
        dx: 1
        dy: 2
        every: 150-165
      - id: inside
        title: It stays between Y 50 and Y 242
        kind: sprite
        sprite: 0
        y: 50-242
        every: 2-165
    hints:
      - >-
        After the add to `bally`: when `bally` is 242 or more, or below 51, turn round by making
        `dy` its negative, 0 − `dy`.
      - check: up
        text: >-
          0 − `dy` is `sec`, `lda #0`, `sbc dy`, `sta dy`: 2 becomes `$FE`, and `$FE` becomes 2.
          Put a breakpoint on your `sta dy` and press **Assemble & run**: A should be `$FE`.
      - check: inside
        text: >-
          Compare after the move, in the same pass: `lda bally`, `cmp #242`, `bcs` to the turn. Then
          `cmp #51` and `bcs` past it: C is clear for 50 and less.
      - check: top
        text: >-
          The same turn works at the top: −2 becomes 2. Both tests can jump to one turn.

quiz:
  recall:
    - id: carry-out
      question: '`clc`, `lda #200`, `adc #100`. Is C set afterwards?'
      choices: ['yes', 'no']
      answer: 'yes'
    - id: borrow
      question: '`sec`, `lda #0`, `sbc #1`. What is in A? Answer in hex.'
      answer: $FF
      notation: hex

review:
  - id: minus-one
    question: How is −1 written in one byte? Answer in hex.
    answer: $FF
    notation: hex
  - id: minus-two
    question: How is −2 written in one byte? Answer in hex.
    answer: $FE
    notation: hex
  - id: minus-one-16
    question: How is −1 written in two bytes? Answer in hex.
    answer: $FFFF
    notation: hex
  - id: sign-bit
    question: Which bit of a signed byte says that it is negative?
    answer: 7
  - id: add-ff
    question: 'A holds 200. What is in A after `clc` and `adc #$FF`?'
    answer: 199
  - id: negate
    question: '`dy` holds 2. What is in `dy` after `sec`, `lda #0`, `sbc dy`, `sta dy`? Answer in hex.'
    answer: $FE
    notation: hex
---

## Recall

From lessons 3.1, 3.2 and 3.3.

## Learn

### Velocity

The ball's **velocity** says how far it moves in one frame: `dx` pixels across and `dy` pixels
down. Each frame the program adds the velocity to the position: X + `dx`, Y + `dy`. Right and
down are plus, left and up are minus. One add does every direction, as long as a byte can hold a
minus.

### Minus in a byte

A byte has no minus sign. The 6502 uses this: −1 is the number that gives 0 when you add 1, and
in a byte that is `$FF`, because `$FF` + 1 = `$100`, and the 1 falls out into C. In the same way
−2 is `$FE`, and −n is 256 − n. This is called **two's complement**.

```
lda #200
clc
adc #$fe  ; 200 + (-2)
          ; A = 198, and C is set
```

Adding `$FE` takes 2 away: the carry out of bit 7 is the extra 256, and it is ignored. Bit 7 is
the sign: 1 for −1 down to −128 (`$FF` to `$80`), 0 for 0 up to 127. It is the bit the N flag
copies (lesson 2.1). Whether `$FE` means 254 or −2 is up to the program; the add is the same.

### Minus in two bytes

X is a 16-bit number, so its velocity is one too: `dx` the low byte, `dxh` the high byte. −2 in
two bytes is `$FFFE`: `dx` = `$FE`, `dxh` = `$FF`. The 16-bit add of lesson 3.3 does the rest. X
300 is `$012C`; `$012C` + `$FFFE` = `$1012A`, and with the 17th bit dropped that is `$012A`, 298.

### Turning round

To turn round, the velocity becomes its negative: 0 − `dy`.

```
sec       ; dy = 0 - dy
lda #0
sbc dy
sta dy
```

2 becomes `$FE` (−2), and `$FE` becomes 2.

## Predict

Read the program. The ball starts at X 100, Y 220 with `dx` = 2 and `dy` = −1.

## Run

Press **Assemble & run**: the ball flies up and to the right until it is gone behind the right
border. Nothing stops it there: X and Y go on counting and wrap round, so two seconds later it
comes back at the bottom left.

Put a breakpoint on `sta bally` in the loop (line 49) and press **Assemble & run**. Type `$C010`
into the address field above the memory view: `$C010` to `$C015` are `ballx`, `ballxh`, `bally`,
`dx`, `dxh` and `dy`. A is the new Y. Press ▶ a few times: `bally` goes down by 1 each time,
`ballx` up by 2. Remove the breakpoint.

## Modify

Make the ball fly up and to the left: 1 pixel left and 2 up per frame, from the same place.

## Make

The ball starts at X 40, Y 150 and flies 1 right and 2 down per frame. Make it bounce: at the
bottom row of the text area, Y 242, it turns round and flies up, and at the top row, Y 50, it
turns round and flies down again.
