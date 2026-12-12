---
title: Counting down

predictions:
  - id: dex-count
    question: How many times does `dex` run?
    answer: 40
    measure: { kind: executions, line: 7 }
    explain: >-
      Once for each X from 40 down to 1. When `dex` turns 1 into 0, `bne` falls through.
  - id: x-at-end
    question: What is X when the program returns to BASIC?
    answer: $00
    measure: { kind: register, register: x }
  - id: z-at-end
    question: Is the Z flag set when the program returns? (1 = set, 0 = clear)
    answer: 1
    measure: { kind: flag, flag: z }
    explain: >-
      `dex` made X zero, which set Z, which is why `bne` did not branch. `rts` does not change
      the flags.

exercises:
  run:
    starter: countdown.asm
    checks:
      - id: top-row
        title: Top row is filled with ●
        kind: memory
        range: $0400-$0427
        equals: $51
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0428-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: half.asm
    checks:
      - id: left-half
        title: Left half of the top row is filled with ●
        kind: memory
        range: $0400-$0413
        equals: $51
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0414-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - text: >-
          The number X starts at is how many times the loop body runs.
      - check: rest
        text: >-
          Too many cells are filled. Half of 40 is 20; where does the program say 40?

  make:
    starter: colour.asm
    solution: colour-fixed.asm
    checks:
      - id: top-row
        title: Top row is filled with ●
        kind: memory
        range: $0400-$0427
        equals: $51
      - id: white
        title: Top row is white
        kind: memory
        range: $d800-$d827
        equals: $01
      - id: rest
        title: Nothing else changed colour
        kind: unchanged
        range: $d828-$dbe7
      - id: uses-dex
        title: The colour loop counts down with dex
        kind: uses
        instruction: dex
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - check: white
        text: >-
          Your loop body runs 40 times, so the count is right, but not the cells. Put a breakpoint
          on `rts`, press Assemble & run, and look at `$D800` in the memory view: the bytes the
          program stored to are highlighted. Where do they start and end?
      - check: rest
        text: >-
          The first pass uses X = 40. Which cell is `$D800` + 40? (40 is `$28`.)
      - text: >-
          The colour loop covers X = 40 … 1 where the row needs 39 … 0. A loop that ends with
          `dex` and `bne` never runs its body with X = 0, so shift the base address in `sta`
          instead, the way the program you ran earlier in this lesson does.
      - diagnostic: undefined-symbol
        text: >-
          Check the label after `bne`: it must match `colour:` exactly, including the spelling.

quiz:
  recall:
    - id: x-at-end
      question: >-
        In lesson 2.3, X counted up from 0 with `inx`, and `cpx #40` decided when to stop. What
        was X when the loop ended?
      answer: $28
      explain: 40, which is `$28`. The last cell was written with X = `$27`.

review:
  - id: dex-z
    question: X holds 1. Which flag does `dex` set here?
    choices: [Z, N, C]
    answer: Z
  - id: countdown-x
    question: '`ldx #40`, then a loop ending in `dex`, `bne loop`. Which values of X does the loop body see?'
    choices: [40 down to 1, 39 down to 0, 40 down to 0]
    answer: 40 down to 1
  - id: base-minus-one
    question: >-
      A loop counts X from 40 down to 1 and must fill `$0400`–`$0427`. Which address goes in
      `sta …,x`?
    answer: $03ff
  - id: dex-ff
    question: X holds 0. What does X hold after `dex`?
    answer: $ff
---

## Recall

From lesson 2.3.

## Learn

`dex` subtracts one from X. Like `inx`, it sets the Z flag when the result is 0 and clears it
otherwise. So a loop that counts down to 0 needs no `cpx`: `dex` followed by `bne loop` goes
round until X reaches 0.

The catch: the loop body never runs with X = 0. Starting at 40, it runs for X = 40, 39, … 1.
That is why the program in the editor stores to `$03ff,x`, one cell before the screen: with X = 1 it
writes `$0400`, and with X = 40 it writes `$0427`.

## Predict

Read the program before you run it. Line 7 is `dex`.

## Run

Press **Assemble & run**. The row looks the same as in lesson 2.3, but it was filled from right to
left.

To check your predictions for X and Z in the register boxes, put a breakpoint on `rts` (line 9) and
press **Assemble & run** again: the C64 stops before `rts`, with X and the flags as the loop left
them.

To watch the last pass happen, put the breakpoint on `dex` (line 7) instead, type `x = 1` into
**Stop at breakpoints only when**, under the C64's buttons, and press **Assemble & run**. The C64
stops before the `dex` that turns 1 into 0. Step once and look at X and Z.

## Modify

Change one number so only the left half of the top row (20 cells) is filled.

## Make

This program fills the top row with balls and then tries to colour it white, counting down. Two
cells come out wrong. Run it, find out which, and fix it. Colour RAM starts at `$D800`, and white
is colour `$01`.

You will see only one of the two on the screen: the other is in a cell that holds a space, and a
space looks the same in every colour. To find both, put a breakpoint on `rts`, press **Assemble &
run**, and look at `$D800` in the memory view: the bytes the program stored to are highlighted.
The check messages also name the cells that are wrong. To look at one pass of the colour loop, put
a breakpoint on `sta $d800,x` and type the X you want into **Stop at breakpoints only when**:
`x = 40` for the first pass, `x = 1` for the last. The note says which address it stores to.
