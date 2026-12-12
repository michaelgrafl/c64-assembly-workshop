---
title: Colour bars

predictions:
  - id: sta-count
    question: How many times does line 6, `sta $0400,x`, run?
    answer: 200
    measure: { kind: executions, line: 6 }
  - id: x-end
    question: What is X when the program returns?
    answer: $C8
    measure: { kind: register, register: x }
    explain: 200, written in hex. The last cell was filled with X = 199 (`$C7`).

exercises:
  run:
    starter: bar.asm
    checks:
      - id: blocks
        title: Rows 0–4 are solid blocks
        kind: memory
        range: $0400-$04c7
        equals: $a0
      - id: red
        title: Rows 0–4 are red
        kind: memory
        range: $d800-$d8c7
        equals: $02
      - id: screen
        title: Nothing else on the screen changed
        kind: unchanged
        range: $04c8-$07e7
      - id: colours
        title: No other cell changed colour
        kind: unchanged
        range: $d8c8-$dbe7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: bar3.asm
    checks:
      - id: blocks
        title: Rows 0–2 are solid blocks
        kind: memory
        range: $0400-$0477
        equals: $a0
      - id: red
        title: Rows 0–2 are red
        kind: memory
        range: $d800-$d877
        equals: $02
      - id: screen
        title: Nothing below row 2 changed on screen
        kind: unchanged
        range: $0478-$07e7
      - id: colours
        title: No cell below row 2 changed colour
        kind: unchanged
        range: $d878-$dbe7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - The number in `cpx` is how many cells the loop fills.
      - check: screen
        text: Three rows are 3 × 40 = 120 cells.

  make:
    starter: bars.asm
    solution: bars-solution.asm
    checks:
      - id: blocks
        title: The whole screen is solid blocks
        kind: memory
        range: $0400-$07e7
        equals: $a0
      - id: red
        title: Rows 0–4 are red
        kind: memory
        range: $d800-$d8c7
        equals: $02
      - id: orange
        title: Rows 5–9 are orange
        kind: memory
        range: $d8c8-$d98f
        equals: $08
      - id: yellow
        title: Rows 10–14 are yellow
        kind: memory
        range: $d990-$da57
        equals: $07
      - id: green
        title: Rows 15–19 are green
        kind: memory
        range: $da58-$db1f
        equals: $05
      - id: light-blue
        title: Rows 20–24 are light blue
        kind: memory
        range: $db20-$dbe7
        equals: $0e
      - id: returns
        title: Returns to BASIC within 2 frames
        kind: returns
        frames: 2
    hints:
      - >-
        Keep the loop as it is, X from 0 to 199, and give it more stores: one `sta` per bar into
        screen memory and one `lda`/`sta` pair per bar into colour RAM, each with its own base
        address.
      - check: blocks
        text: >-
          Each bar is 200 cells, so the bars start 200 (`$C8`) cells apart in screen memory:
          `$0400`, `$04C8`, `$0590`, … Add `$C8` each time.
      - check: orange
        text: >-
          The colour bars start 200 cells apart too: `$D800`, `$D8C8`, `$D990`, … The second bar
          is orange, colour 8.
      - check: light-blue
        text: >-
          The fifth bar starts at `$D800` + 800 = `$DB20`. Light blue is 14, `$0E`; not blue (6),
          which is the background colour and would make the bar invisible.
      - check: returns
        text: >-
          If the program no longer returns, check that `inx`, `cpx #200` and `bne loop` are still
          at the end of the loop, after all the stores.
      - diagnostic: branch-out-of-range
        text: >-
          A branch reaches only about 128 bytes back. The loop body needs just one `sta` per bar
          for the blocks and one `lda`/`sta` pair per bar for the colours; anything more can go.

quiz:
  recall:
    - id: screen-cells
      question: How many character cells does the screen have?
      answer: 1000
    - id: x-max
      question: What is the largest number X can hold, in decimal?
      answer: 255
      notation: decimal

review:
  - id: reverse
    question: What screen code shows a solid block (a reversed space)?
    answer: $a0
  - id: reverse-rule
    question: What do you add to a screen code to get the reversed character?
    answer: $80
  - id: bar-step
    question: How many cells are five screen rows?
    answer: 200
  - id: count-up-compare
    question: X counts up from 0 to fill 200 cells. Which compare ends the loop?
    answer: ['cpx #200', 'cpx #$c8']
  - id: count-down-base
    question: >-
      X counts down from 200 to 1 to fill `$0400`–`$04C7`. Which base address goes in `sta …,x`?
    answer: $03ff
---

## Recall

The two numbers this lesson is about.

## Learn

### Solid blocks

Screen codes `$80`–`$FF` are the reversed versions of `$00`–`$7F`: the character's pixels and
its background swap. A space is `$20`, so `$A0` is a reversed space, a cell filled with the
character's colour. ([sta.c64.org, screen codes](https://sta.c64.org/cbm64scr.html); the tests of
this course check this in the character ROM.)

### A thousand cells, one byte of X

A loop over X can reach at most 256 cells, but the screen has 1000. Split it: 1000 = 5 × 200.
One loop with X from 0 to 199 can fill five bars of 200 cells, five rows each, with one `sta` per
bar, each at its own base address:

| Bar | Rows  | Screen  | Colour  |
| --- | ----- | ------- | ------- |
| 1   | 0–4   | `$0400` | `$D800` |
| 2   | 5–9   | `$04C8` | `$D8C8` |
| 3   | 10–14 | `$0590` | `$D990` |
| 4   | 15–19 | `$0658` | `$DA58` |
| 5   | 20–24 | `$0720` | `$DB20` |

Each base is 200 (`$C8`) after the one before. The last cell, `$0720` + 199, is `$07E7`: the
bars end exactly at the bottom of the screen.

### Up or down?

You have seen both ways to run a loop. Counting **up** (`ldx #0` … `inx`, `cpx #200`, `bne`)
gives X the values 0 to 199, so the base is the first cell. Counting **down** (`ldx #200` …
`dex`, `bne`) gives 200 to 1, saves the compare, but needs the base one below the first cell
(`$03FF`). Both fill the same cells. Mixing the two, a loop that counts down with the base address
of one that counts up, was the bug in lesson 2.4. This lesson counts up.

## Predict

Read the program: one bar, five rows tall.

## Run

Press **Assemble & run**. To see X in the register box as the loop leaves it, put a breakpoint on
`rts` first.

## Modify

Change one number so the bar is three rows tall.

## Make

The module project: fill the whole screen with five bars, five rows each: red, orange, yellow,
green and light blue from top to bottom.

When the program returns, BASIC prints `READY.` across one of your bars, over six of your blocks.
That is fine: the checks look at the screen at the moment your program returns, before BASIC
prints anything.
