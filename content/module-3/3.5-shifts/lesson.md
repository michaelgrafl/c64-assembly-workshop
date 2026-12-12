---
title: Shifts
introduces:
  instructions: [asl, lsr, rol, ror]

predictions:
  - id: times-8
    question: What is in `$C000` when the program returns?
    answer: $A8
    measure: { kind: memory, address: $c000 }
    explain: >-
      21 × 8 = 168, which is `$A8`. In binary, `%00010101` moved three places left is
      `%10101000`.
  - id: half
    question: What is in `$C001` when the program returns?
    answer: $54
    measure: { kind: memory, address: $c001 }
    explain: 168 / 2 = 84, which is `$54`.
  - id: c-end
    question: Is the C flag set when the program returns? (1 = set, 0 = clear)
    answer: 0
    measure: { kind: flag, flag: c }
    explain: >-
      `lsr` moved bit 0 of `$A8` into C. `$A8` is even, its bit 0 is 0, so C is clear: nothing was
      left over when halving.

exercises:
  run:
    starter: shift.asm
    checks:
      - id: times-8
        title: '$C000 holds 168 ($A8)'
        kind: memory
        range: $c000
        equals: $a8
      - id: half
        title: '$C001 holds 84 ($54)'
        kind: memory
        range: $c001
        equals: $54
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: shift200.asm
    checks:
      - id: times-8
        title: '$C000 holds 200 ($C8)'
        kind: memory
        range: $c000
        equals: $c8
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - The three shifts multiply by 8. Which number times 8 is 200?
      - check: times-8
        text: 200 / 8 = 25. Change the number in `lda`.

  make:
    starter: row17.asm
    solution: row17-solution.asm
    checks:
      - id: low
        title: '$FB holds $A8, the low byte of $06A8'
        kind: memory
        range: $fb
        equals: $a8
      - id: high
        title: '$FC holds $06, the high byte of $06A8'
        kind: memory
        range: $fc
        equals: $06
      - id: shifts
        title: Uses shifts
        kind: uses
        instruction: asl
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Three steps. First row × 8 with three `asl` on A (17 × 8 = 136 still fits) and keep it in
        `$FD`. Then put row × 8 into `$FB`/`$FC` as a 16-bit number and shift it left twice with
        `asl $fb` and `rol $fc`: that makes row × 32. Last, add `$FD` and `$0400` to it.
      - check: high
        text: >-
          Put a breakpoint on `clc` (or on the first instruction after your shifts) and press
          **Assemble & run**. `$FB`/`$FC` should hold 17 × 32 = 544, `$0220`. If `$FC` is 0, the bit
          that fell out of `$FB` went nowhere: shift the high byte with `rol`, not `asl`.
      - check: low
        text: >-
          17 × 40 = 680 is `$02A8`, plus `$0400` makes `$06A8`. If the shifts are right, check the
          16-bit add at the end: `clc`, the low bytes with `adc $fd`, then the high byte with
          '`adc #$04`, which adds the carry too.'

quiz:
  recall:
    - id: and-keeps
      question: 'A holds `$D7`. After `and #$0f`, what is in A?'
      answer: $07
    - id: how-many-clc
      question: How many `clc` does a 16-bit addition need?
      answer: 1

review:
  - id: asl-doubles
    question: A holds `$15` (21). After `asl`, what is in A?
    answer: $2a
  - id: asl-bit7
    question: '`asl` shifts A left. Where does bit 7 go?'
    choices: [into C, into bit 0, nowhere]
    answer: into C
  - id: lsr-halves
    question: A holds 7. After `lsr`, what is in A?
    answer: 3
  - id: lsr-carry
    question: A holds 7. After `lsr`, is C set or clear?
    choices: [set, clear]
    answer: set
  - id: rol
    question: Which instruction shifts left and puts the old C into bit 0?
    answer: rol
  - id: times-8
    question: How many `asl` multiply A by 8?
    answer: 3
  - id: times-40
    question: Row × 40 = row × 32 + row × …
    answer: 8
---

## Recall

From lessons 3.4 and 3.3.

## Learn

### Shift left: times 2

`asl` (**a**rithmetic **s**hift **l**eft) moves every bit of A one place to the left. Bit 7 falls
out into C, and bit 0 becomes 0. In binary, one place to the left doubles a number, just as a 0
added on the right multiplies a decimal number by 10:

```
21   %00010101
asl  %00101010   42, C = 0
```

Two shifts multiply by 4, three by 8. When bit 7 was 1, the result does not fit in a byte, and the
1 that fell out is in C.

### Shift right: half

`lsr` (**l**ogical **s**hift **r**ight) moves the bits to the right. Bit 0 falls out into C, and
bit 7 becomes 0. That halves the number, rounding down; C holds what was left over, 1 for an odd
number and 0 for an even one.

### Rotate: shifts across two bytes

`rol` (**ro**tate **l**eft) is `asl`, except that bit 0 gets the old C instead of a 0. `ror`
(**ro**tate **r**ight) is `lsr` with the old C going into bit 7.

| Instruction | Bits move | Into the empty bit | Bit that falls out |
| ----------- | --------- | ------------------ | ------------------ |
| `asl`       | left      | 0                  | into C             |
| `lsr`       | right     | 0                  | into C             |
| `rol`       | left      | the old C          | into C             |
| `ror`       | right     | the old C          | into C             |

That is how to shift a 16-bit number: `asl $fb` shifts the low byte and drops its bit 7 into C,
then `rol $fc` shifts the high byte and takes that bit in. The carry links the two bytes again, as
it did for adding in lesson 3.3.

All four work on A (`asl`) or on a byte in memory (`asl $fb`), and set Z and N from the result.
Source: [masswerk, 6502 instruction set](https://www.masswerk.at/6502/6502_instruction_set.html),
"ASL", "LSR", "ROL", "ROR"; the tests of this course check the table in the emulator.

### Times 40

Shifts only multiply by 2, 4, 8, 16 and so on. For other numbers, add up shifts: 40 = 32 + 8, so
row × 40 = row × 32 + row × 8. That is the row address from lesson 3.3 without the loop. Row × 8 is
at most 24 × 8 = 192 and fits in a byte; row × 32 can be up to 768 and needs 16 bits.

## Predict

Read the program. 21 is `%00010101`.

## Run

Press **❚▶ Step** (Assemble & step) and **Step** through the program. After each `asl`, A doubles:
`$2A`, `$54`, `$A8`. The note on each shift says which way it moves the bits. On `lsr`, watch C:
bit 0 of `$A8` is 0, so C stays dark.

## Modify

Change one number so that `$C000` gets 200 (`$C8`).

## Make

Work out the address of row 17, this time with shifts instead of a loop as in lesson 3.3:
row × 40 = row × 32 + row × 8, then add `$0400`. Leave the address in `$FB` (low) and `$FC` (high). `$FD` is free for
keeping row × 8 in between.
