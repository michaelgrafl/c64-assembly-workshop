---
title: Numbers bigger than 255

predictions:
  - id: low
    question: What is in `$FB`, the low byte, when the program returns?
    answer: $18
    measure: { kind: memory, address: $fb }
    explain: >-
      `$F0` + `$28` = `$118`. The low byte keeps `$18`, and the 1 in front goes into C.
  - id: high
    question: What is in `$FC`, the high byte, when the program returns?
    answer: $05
    measure: { kind: memory, address: $fc }
    explain: >-
      `$04` + `$00` + the carry from the low byte = `$05`. Together: `$0518`, which is `$04F0` +
      40.
  - id: c-end
    question: Is the C flag set when the program returns? (1 = set, 0 = clear)
    answer: 0
    measure: { kind: flag, flag: c }
    explain: The high bytes added up to `$05`, which fits, so the second `adc` cleared C.

exercises:
  run:
    starter: add16.asm
    checks:
      - id: number
        title: '$FB and $FC hold $0518, low byte first'
        kind: memory
        range: $fb-$fc
        equals: [$18, $05]
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: sub16.asm
    checks:
      - id: low
        title: '$FB holds $F0, the low byte of $04F0'
        kind: memory
        range: $fb
        equals: $f0
      - id: high
        title: '$FC holds $04, the high byte of $04F0'
        kind: memory
        range: $fc
        equals: $04
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Five changes: the two bytes you start from (`$18` and `$05`), `sec` instead of `clc`, and
        `sbc` instead of `adc`, twice.
      - check: low
        text: >-
          `$18` − `$28` borrows: it gives `$F0` with C clear. If `$FB` is something else, check the
          low byte you start from and that the first subtraction is `sbc #$28`.
      - check: high
        text: >-
          If `$FC` is `$05`, the borrow got lost. Use one `sec`, before the low byte, and no `clc` or
          `sec` between the two `sbc`: the second must see the borrow from the first.

  make:
    starter: row24.asm
    solution: row24-solution.asm
    checks:
      - id: low
        title: '$FB holds $C0, the low byte of $07C0'
        kind: memory
        range: $fb
        equals: $c0
      - id: high
        title: '$FC holds $07, the high byte of $07C0'
        kind: memory
        range: $fc
        equals: $07
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Put the 16-bit add from the program you ran into a loop: X counts down from 24, with `dex`
        and `bne` as in lesson 2.4.
      - check: high
        text: >-
          If `$FC` is still `$04`, the carry never reached the high byte. Every pass needs both
          halves: `clc`, the low byte with `adc #40`, then the high byte with `adc #0`.
      - check: low
        text: >-
          Put a breakpoint on `dex` and press **Assemble & run**. Each stop is one pass. With `$FB`
          typed into the memory view's address field, `$FB` and `$FC` should go up by 40 (`$28`)
          each time: `$0428`, `$0450`, …
      - check: returns
        text: >-
          If the program never returns, the loop never ends. Is `ldx #24` before the loop label, not
          inside the loop?

quiz:
  recall:
    - id: sbc-borrow
      question: 'A holds 5. After `sec` and `sbc #7`, is C set or clear?'
      choices: [set, clear]
      answer: clear
    - id: low-first
      question: '`$D020` is stored in a program as two bytes. Which comes first?'
      choices: [$20, $D0]
      answer: $20

review:
  - id: low-byte
    question: What is the low byte of `$04F0`?
    answer: $f0
  - id: high-byte
    question: What is the high byte of `$04F0`?
    answer: $04
  - id: order
    question: When you add two 16-bit numbers, which bytes do you add first?
    choices: [the low bytes, the high bytes]
    answer: the low bytes
  - id: how-many-clc
    question: How many `clc` does a 16-bit addition need?
    answer: 1
  - id: carry-over
    question: '`$FB`/`$FC` hold `$04F0`. After adding 40 (`$28`), what does `$FC` hold?'
    answer: $05
  - id: largest
    question: What is the largest number two bytes can hold, in hex?
    answer: $ffff
    notation: hex
---

## Recall

From lessons 3.2 and 0.3.

## Learn

### Two bytes, one number

One byte holds 0 to 255. Two bytes hold 0 to 65535 (`$FFFF`), as many as there are addresses.
Such a 16-bit number is split into a **high byte** and a **low byte**: `$04F0` has the high byte
`$04` and the low byte `$F0`. Keep the two in two cells next to each other, low byte first, the
order the 6502 uses for addresses in its instructions (lesson 0.3). In this lesson the number lives
in `$FB` (low) and `$FC` (high), two of the free zero-page cells from lesson 1.2.

### Adding: low byte first

Add the way you add on paper, from the right. One `clc`, then the low bytes with `adc`, then the
high bytes with `adc`. If the low bytes do not fit in a byte, `adc` sets C, and the second `adc`
adds that 1 to the high byte. That is what the carry is for.

```
$04F0 + $0028
low:  $F0 + $28 + C (0) = $118
      low byte $18, C = 1
high: $04 + $00 + C (1) = $05
      high byte $05
sum:  $0518
```

Only the first add gets a `clc`. A `clc` between the two would throw the carry away.

### Subtracting: low byte first too

The same with `sec` and `sbc`: one `sec`, then the low bytes, then the high bytes. If the low
subtraction borrows, it clears C, and the high subtraction takes 1 more away.

### Rows of the screen

`$04F0` is not a random number: it is the address of row 6 of the screen (`$0400` + 6 × 40). Add 40
and you get the start of row 7, `$0518`. A row address is a 16-bit number, and in module 4 your
programs will use one to draw anywhere on the screen.

## Predict

Read the program. `$F0` + `$28` does not fit in a byte.

## Run

Put a breakpoint on `adc #$00` (line 14) and press **Assemble & run**. The C64 stops before the
high byte is added. C is lit: the low add carried. A holds the high byte, `$04`. Type `$FB` into
the address field above the memory view: `$00FB` holds `$18`, highlighted because the program
stored it. Press **Step**: A becomes `$05`, `$04` + `$00` + the carry, and C goes
dark.

## Modify

Turn the program round: start from `$0518` and take 40 away, so that `$FB` and `$FC` end up
holding `$04F0` again.

## Make

Work out where the bottom row of the screen starts, row 24, by adding 40 to `$0400` 24 times. Leave
the address in `$FB` (low) and `$FC` (high).
