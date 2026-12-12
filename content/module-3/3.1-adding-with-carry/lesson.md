---
title: Adding with carry
introduces:
  instructions: [clc, adc]

predictions:
  - id: a-end
    question: What is in `$C000` when the program returns?
    answer: $10
    measure: { kind: memory, address: $c000 }
    explain: >-
      `$F0` + `$20` is `$110` (272). A keeps only the low 8 bits, `$10`; the 1 in front does not
      fit.
  - id: c-end
    question: Is the C flag set when the program returns? (1 = set, 0 = clear)
    answer: 1
    measure: { kind: flag, flag: c }
    explain: >-
      The sum did not fit in a byte, so `adc` set C: the 1 that did not fit went into the carry.
      `sta` and `rts` leave the flags alone.
  - id: z-end
    question: Is the Z flag set when the program returns? (1 = set, 0 = clear)
    answer: 0
    measure: { kind: flag, flag: z }
    explain: >-
      Z is set from the new A, `$10`, which is not 0. The sum was not 0 either way.

exercises:
  run:
    starter: add.asm
    checks:
      - id: sum
        title: '$C000 holds $10'
        kind: memory
        range: $c000
        equals: $10
      - id: carry
        title: The carry is set
        kind: flag
        flag: c
        set: true
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: add2.asm
    checks:
      - id: sum
        title: '$C000 holds $FF (255)'
        kind: memory
        range: $c000
        equals: $ff
      - id: carry
        title: The carry is clear
        kind: flag
        flag: c
        set: false
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - 'Keep `lda #$f0` and change the number that is added.'
      - check: sum
        text: >-
          255 is `$FF`. What do you add to `$F0` to get `$FF`? Count on from `$F0`: `$F1`, `$F2`,
          … up to `$FF`.
      - check: carry
        text: >-
          C is set when the sum is 256 or more. If C is still set, the number you add is too big.

  make:
    starter: counters.asm
    solution: counters-fixed.asm
    checks:
      - id: first
        title: '$FB holds $01'
        kind: memory
        range: $fb
        equals: $01
      - id: second
        title: '$FC holds $12'
        kind: memory
        range: $fc
        equals: $12
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - check: second
        text: >-
          'Put a breakpoint on `adc #2` (line 17) and press **Assemble & run**. Look at C, the'
          right-most flag in the register box, before the add runs. What does `adc` add besides
          the 2?
      - check: second
        text: >-
          The first add, `$FE` + 3, did not fit in a byte, so it set C. Nothing cleared C before
          the second `adc`, which added 2 and the carry.
      - check: first
        text: The first counter was right in the program you were given. Did you change its add?

quiz:
  recall:
    - id: cpx-equal
      question: 'X holds `$3A`. After `cpx #$3a`, is C set or clear?'
      choices: [set, clear]
      answer: set
    - id: f0
      question: What is `$F0` in decimal?
      answer: 240
      notation: decimal
      explain: F is 15, so 15 × 16 = 240.

review:
  - id: adc-adds
    question: '`adc #$05` adds `$05` to A, and also adds …'
    choices: [the C flag, the Z flag, nothing else]
    answer: the C flag
  - id: clc
    question: Which instruction clears the carry before an addition?
    answer: clc
  - id: wrap
    question: 'A holds `$F0`. After `clc` and `adc #$20`, what is in A?'
    answer: $10
  - id: wrap-carry
    question: 'A holds `$F0`. After `clc` and `adc #$20`, is C set or clear?'
    choices: [set, clear]
    answer: set
  - id: carry-in
    question: 'A holds `$10` and C is set. After `adc #$05`, what is in A?'
    answer: $16
  - id: fits
    question: After `clc` and `adc`, C is clear when the sum is at most …
    answer: 255
---

## Recall

From lesson 2.2, and a number from lesson 0.1.

## Learn

### Add with carry

`adc #$20` adds `$20` to A, and adds the C flag as well: A = A + `$20` + C. The name says so:
**ad**d with **c**arry. The 6502 has no add without the carry, so before a fresh addition you
clear C with `clc` (**cl**ear **c**arry). `clc` then `adc` is the pair you will write every time.

`adc` also takes an address (`adc $c000`, `adc $fb`): then it adds the byte stored there.

### When the sum does not fit

A holds 8 bits, a number from 0 to 255. When the sum is 256 or more, A keeps the low 8 bits (the
sum minus 256) and C is set: the 1 that did not fit is carried out into C, like the carry when you
add by hand (7 + 5 = 12: write 2, carry 1). When the sum fits, `adc` clears C.

| A     | +     | C   | Sum    | A after | C after |
| ----- | ----- | --- | ------ | ------- | ------- |
| `$F0` | `$0F` | 0   | `$FF`  | `$FF`   | 0       |
| `$F0` | `$20` | 0   | `$110` | `$10`   | 1       |
| `$F0` | `$0F` | 1   | `$100` | `$00`   | 1       |

Z and N are set from the new A, as after a load (lesson 2.1). Source:
[masswerk, 6502 instruction set](https://www.masswerk.at/6502/6502_instruction_set.html), "ADC";
the tests of this course check every row of the table in the emulator.

So C has a second job. After a compare it means "greater or equal" (lesson 2.2); after an add it
holds the carry. Why the same flag does both comes in the next lesson. What the carry is good for
comes in lesson 3.3: it is how the 6502 adds numbers bigger than 255.

## Predict

Read the program. 240 + 32 is 272.

## Run

Press **❚▶ Step** at the top of the editor (Assemble & step), then **Step** under the C64 screen,
one instruction at a time. Watch C, the right-most flag in the register box: `clc` clears it.
Before `adc` runs, its note shows the sum it is about to do, with C in it. After `adc`, A is `$10`
and C is lit. Press ▶ to let the program finish.

## Modify

Change one number so that `$C000` gets 255 (`$FF`), the largest sum that still fits, and C stays
clear.

## Make

A debugging exercise, and the most common bug in 6502 arithmetic. The program adds 3 to one
counter and 2 to another. The first comes out right, the second one too big. Find the bug and fix
it.
