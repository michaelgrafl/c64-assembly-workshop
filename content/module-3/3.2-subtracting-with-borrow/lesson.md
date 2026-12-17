---
title: Subtracting with borrow
introduces:
  instructions: [sec, sbc]

predictions:
  - id: result
    question: What is in `$C000` when the program returns?
    answer: $FE
    measure: { kind: memory, address: $c000 }
    explain: >-
      5 − 7 is −2, which a byte cannot hold. The result wraps around below 0: 256 − 2 = 254, which
      is `$FE`. Counting down from 5: 4, 3, 2, 1, 0, `$FF`, `$FE`.
  - id: c-end
    question: Is the C flag set when the program returns? (1 = set, 0 = clear)
    answer: 0
    measure: { kind: flag, flag: c }
    explain: >-
      7 is more than 5, so the subtraction had to borrow, and `sbc` cleared C to say so.
  - id: n-end
    question: Is the N flag set when the program returns? (1 = set, 0 = clear)
    answer: 1
    measure: { kind: flag, flag: n }
    explain: N is bit 7 of the new A. `$FE` is `%11111110`, so N is set.

exercises:
  run:
    starter: sub.asm
    checks:
      - id: result
        title: '$C000 holds $FE'
        kind: memory
        range: $c000
        equals: $fe
      - id: borrow
        title: The carry is clear (a borrow)
        kind: flag
        flag: c
        set: false
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: sub2.asm
    checks:
      - id: result
        title: '$C000 holds 0'
        kind: memory
        range: $c000
        equals: 0
      - id: no-borrow
        title: The carry is set (no borrow)
        kind: flag
        flag: c
        set: true
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - Change the number that is taken away, or the number you start from.
      - check: result
        text: A number minus itself is 0.
      - check: no-borrow
        text: >-
          Is `sec` still in front of `sbc`? Without it, C is whatever was left over, and `sbc`
          may take away one more.

  make:
    starter: divide.asm
    solution: divide-solution.asm
    checks:
      - id: quotient
        title: X holds 14, the number of 7s in 100
        kind: register
        register: x
        equals: 14
      - id: remainder
        title: '$C000 holds 2, what is left over'
        kind: memory
        range: $c000
        equals: 2
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Make a loop: store what is left, take 7 away with `sec` and `sbc #7`, count with `inx`,
        and branch back with `bcs` while nothing was borrowed.
      - check: remainder
        text: >-
          Store A at `$C000` at the start of every pass, before the `sbc`. On the last pass the
          subtraction borrows, and the value stored just before it, 2, is what is left over.
      - check: quotient
        text: >-
          Put a breakpoint on `rts` and look at X. If it is 15, you also counted the last 7, the
          one that did not fit; take one off after the loop with `dex`. If it is 0, the loop never
          went round: is the branch `bcs`, and does it come after the `sbc`?
      - check: returns
        text: >-
          A loop that never ends starts from 100 again in every pass. The loop label belongs after
          `lda #100`, on the `sta $c000`, so that A keeps what is left from one pass to the next.

quiz:
  recall:
    - id: adc-wrap
      question: 'A holds `$FF`. After `clc` and `adc #1`, what is in A?'
      answer: $00
    - id: adc-carry
      question: 'A holds `$FF`. After `clc` and `adc #1`, is C set or clear?'
      choices: [set, clear]
      answer: set

review:
  - id: sec
    question: Which instruction sets the carry before a subtraction?
    answer: sec
  - id: below-zero
    question: 'A holds 5. After `sec` and `sbc #7`, what is in A?'
    answer: $fe
  - id: borrow-flag
    question: 'A holds 5. After `sec` and `sbc #7`, is C set or clear?'
    choices: [set, clear]
    answer: clear
  - id: c-clear-means
    question: After `sbc`, C is clear. What does that mean?
    choices: [the subtraction borrowed, nothing was borrowed, the result is 0]
    answer: the subtraction borrowed
  - id: no-sec
    question: 'A holds 7 and C is clear. After `sbc #5`, what is in A?'
    answer: 1
  - id: cmp-keeps
    question: '`cmp` subtracts like `sbc` but throws the result away. Which register keeps its value?'
    choices: [A, X, Y]
    answer: A
---

## Recall

From lesson 3.1.

## Learn

### Subtract with carry

`sbc #7` subtracts 7 from A. Like `adc`, it uses C, but the other way round: C set means
"nothing borrowed", and when C is clear `sbc` takes away 1 more. A = A − 7 − (1 − C). So before a
fresh subtraction you set C with `sec` (**se**t **c**arry): `sec` then `sbc`.

After the subtraction, C says whether it had to borrow:

- C set: no borrow. A was at least as big as the number taken away, and the result is 0 or more.
- C clear: a borrow. The result went below 0 and wrapped around: 5 − 7 = −2 is stored as
  256 − 2 = 254, `$FE`.

| A   | −   | C before | A after | C after  |
| --- | --- | -------- | ------- | -------- |
| 7   | 5   | 1        | 2       | 1        |
| 5   | 5   | 1        | 0       | 1 (Z: 1) |
| 5   | 7   | 1        | `$FE`   | 0        |
| 7   | 5   | 0        | 1       | 1        |

Source: [masswerk, 6502 instruction set](https://www.masswerk.at/6502/6502_instruction_set.html),
"SBC"; the tests of this course check every row in the emulator. Like `adc`, `sbc` also takes an
address (`sbc $fb`), and it sets Z and N from the new A.

### Why a compare sets C

`cmp #$3a` is a subtraction: A − `$3A`, as if C were set, with the result thrown away. A keeps its
value and only the flags change. If A is `$3A` or more, nothing is borrowed and C is set; if A is
less, the subtraction borrows and C is clear. That is why C means "greater or equal" after a
compare (lesson 2.2): it is the same carry as after `sbc`. `cpx` and `cpy` do the same with X and
Y. A compare needs no `sec`; it ignores the C it finds.

### Dividing

The 6502 has no instruction to divide, and none to multiply (the masswerk list above has all of
its instructions). To divide 20 by 6, take 6 away as often as you can without borrowing: 20, 14,
8, 2. That is 3 times, with 2 left over.

## Predict

Read the program. 7 is more than 5.

## Run

Press **❚▶ Step** (Assemble & step) and **Step** through the program. `sec` lights C. Before `sbc`
runs, its note shows the subtraction, with C in it. After `sbc`, A is `$FE`, C is dark (a borrow)
and N is lit.

## Modify

Change one number so that `$C000` gets 0 and C stays set.

## Make

Divide 100 by 7 the way the Learn step shows. At the end, X should hold how many 7s fit into 100,
and `$C000` what is left over.

One thing helps: `sta`, `inx` and `dex` leave C alone, so a branch on C after them still sees the
carry from `sbc`.
