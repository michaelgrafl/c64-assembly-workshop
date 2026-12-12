---
title: Compare and count up
introduces:
  instructions: [cmp, cpx, cpy, bcc, bcs]

predictions:
  - id: stx-count
    question: How many times does line 5, `stx $0400`, run?
    answer: 10
    measure: { kind: executions, line: 5 }
    explain: Once for each digit, X = `$30` … `$39`.
  - id: cell
    question: What is in `$0400` when the program returns?
    answer: $39
    measure: { kind: memory, address: $0400 }
    explain: >-
      The last value stored is `$39`, the digit 9. After storing it, `inx` makes X `$3A`, the
      compare finds X is not below `$3A`, and the loop ends before `$3A` is ever stored.
  - id: x-end
    question: What is X when the program returns?
    answer: $3A
    measure: { kind: register, register: x }
  - id: c-end
    question: Is the C flag set when the program returns? (1 = set, 0 = clear)
    answer: 1
    measure: { kind: flag, flag: c }
    explain: >-
      The last compare was X = `$3A` with `$3A`. Equal counts as "greater or equal", so C is set,
      and that is why `bcc` did not branch.

exercises:
  run:
    starter: digits.asm
    checks:
      - id: cell
        title: The top left cell shows 9
        kind: text
        at: $0400
        equals: '9'
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0401-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: digits5.asm
    checks:
      - id: cell
        title: The top left cell shows 5
        kind: text
        at: $0400
        equals: '5'
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0401-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - The number in `cpx` decides where the loop stops.
      - check: cell
        text: >-
          The loop stores every value below the number in `cpx`. 5 is `$35`, so the compare needs
          the value right after it.

  make:
    starter: letters.asm
    solution: letters-fixed.asm
    checks:
      - id: cell
        title: The top left cell shows Z
        kind: text
        at: $0400
        equals: z
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0401-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - check: cell
        text: >-
          Did `sty` ever run with Y = `$1A`, the screen code of Z? Put a breakpoint on
          `sty $0400` (line 6), type `y = $1a` into **Stop at breakpoints only when** under the
          C64's buttons, and press Assemble & run. If the C64 does not stop there, it never did.
      - check: cell
        text: >-
          `bcc` loops only while Y is **below** the compare value, so the compare value itself is
          never stored. Compare the program you ran: it stops at `$3A` to show `$39`.
      - check: rest
        text: Only `$0400` should change. Did an address in `sty` change by accident?

quiz:
  recall:
    - id: bne
      question: '`bne` branches when the Z flag is …'
      choices: [set, clear]
      answer: clear
    - id: dex-zero
      question: X holds 1. After `dex`, is Z set or clear?
      choices: [set, clear]
      answer: set

review:
  - id: cpx-equal
    question: 'X holds `$3A`. After `cpx #$3a`, which flags are set?'
    choices: [Z only, C only, Z and C, neither]
    answer: Z and C
  - id: cpx-less
    question: 'X holds `$39`. After `cpx #$3a`, is C set or clear?'
    choices: [set, clear]
    answer: clear
  - id: bcc
    question: '`bcc` branches when …'
    choices: [C is clear, C is set, Z is set]
    answer: C is clear
  - id: bcs-meaning
    question: 'After `cmp #10`, `bcs` branches when A is …'
    choices: [less than 10, 10 or more, exactly 10]
    answer: 10 or more
  - id: cmp-a
    question: Which instruction compares A with a value?
    answer: cmp
  - id: cpx-keeps
    question: Does `cpx` change X?
    choices: [yes, no]
    answer: no
---

## Recall

From lesson 2.1.

## Learn

### Compare

`cpx #$3a` **compares** X with `$3A`: it subtracts `$3A` from X, throws the result away, and
sets the flags from it. X itself does not change. `cmp` does the same for A and `cpy` for Y, and
all three also take an address (`cmp $c000`).

| After comparing a register with a value | Z     | C     |
| --------------------------------------- | ----- | ----- |
| register < value                        | clear | clear |
| register = value                        | set   | set   |
| register > value                        | clear | set   |

So Z means "equal", and C means "greater or equal". N changes too: it is set from bit 7 of the difference,
which is rarely useful after a compare.
([masswerk, 6502 instruction set](https://www.masswerk.at/6502/6502_instruction_set.html),
"Compare instructions".) The compare treats both as numbers from 0 to 255; module 3 explains why
the flag is called carry.

### Branches on C

- `bcc` jumps if C is clear: the register was **less than** the value.
- `bcs` jumps if C is set: the register was **greater than or equal to** it.

Together with `beq` and `bne` (equal, not equal) you can test for less than, greater or equal,
equal and not equal, each with one branch. "Greater than" has no branch of its own: it is "greater
or equal, and not equal", which takes two branches, or compare with the next value up instead
(X > 5 is the same as X ≥ 6).

### Counting up

Load X with the first value, then the loop body, `inx`, a `cpx`, and a branch back. The value in
`cpx` is one past the last value the body sees, because the loop ends as soon as X reaches it. Most off-by-one bugs come
from forgetting that.

## Predict

Read the program. X counts from `$30` (the digit 0) upwards.

## Run

Press **Assemble & run**. The digits go by far too fast to see, so stop the loop on each pass:
put a breakpoint on `bcc loop` (line 8) and press **Assemble & run** again. At each stop, look at
X, at the C flag, and at `$0400` in the memory view, which holds the digit just stored. The note
under the line says whether `bcc` will branch. Press ▶ to run on to the next stop, until the
branch is not taken.

A breakpoint can also wait for one pass. Type `x = $3a` into **Stop at breakpoints only when**,
under the C64's buttons, and press **Assemble & run** again: this time the C64 stops at `bcc loop`
only when X is `$3A`, which is the last pass, where the branch is not taken.

## Modify

Change one number so the last digit shown is 5.

## Make

A debugging exercise. This program should show the letters A to Z one after another and end on Z,
but it ends on Y. Find the bug and fix it.
