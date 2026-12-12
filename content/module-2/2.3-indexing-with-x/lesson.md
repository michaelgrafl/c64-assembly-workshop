---
title: Indexing with X

predictions:
  - id: loop-count
    question: How many times does line 5 run?
    answer: 40
    measure: { kind: executions, line: 5 }
    explain: >-
      Once per column: X goes `$00`, `$01`, … `$27`, and that is 40 values.
  - id: x-at-end
    question: What is X when the loop ends?
    answer: $28
    measure: { kind: register, register: x }
    explain: >-
      The last cell written is `$0427`, with X = `$27`. But `inx` runs once more before `cpx`
      lets the loop end, so X is `$28` (40). The Run step shows how to see it.

exercises:
  run:
    starter: row.asm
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
    solution: row2.asm
    checks:
      - id: second-row
        title: Second row is filled with ●
        kind: memory
        range: $0428-$044f
        equals: $51
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except: $0428-$044f
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - text: >-
          The row a loop fills is decided by the address in `sta $0400,x`; how many cells it fills
          is decided by `cpx #40`.
      - check: second-row
        text: >-
          A row is 40 cells, so the second row starts 40 bytes after `$0400`. 40 in hex is `$28`.
      - check: rest
        text: >-
          If the top row is still filled, the address in `sta` has not changed yet. If some other
          row is filled, count again: `$0400` + `$28` = `$0428`.

  make:
    starter: hearts.asm
    solution: hearts-solution.asm
    checks:
      - id: bottom-row
        title: Bottom row is filled with ♥
        kind: memory
        range: $07c0-$07e7
        equals: $53
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except: $07c0-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - text: >-
          Start from the program you ran: the loop is the same, only the screen code and the
          address in `sta` change.
      - check: bottom-row
        text: >-
          The bottom row is row 24 (rows count from 0). It starts 24 × 40 = 960 bytes after
          `$0400`. 960 is `$03C0`, so the row starts at `$07C0`.
      - check: returns
        text: >-
          A program that never gets back to BASIC is usually a loop that never ends. Check that X
          is counted with `inx`, compared with `cpx #40`, and that `rts` comes after `bne`.
      - diagnostic: undefined-symbol
        text: >-
          A label must be spelt the same where it is defined (`loop:`) and where it is used
          (`bne loop`), including upper and lower case.

quiz:
  recall:
    - id: cpx-40
      question: >-
        A loop ends with `cpx #40` and `bne loop`. X has just reached 40. Does `bne` jump back?
      choices: [yes, no]
      answer: no
      explain: >-
        `cpx #40` with X = 40 finds them equal and sets Z. `bne` only jumps while Z is clear.
    - id: row-1
      question: At which address does row 1 of the screen start?
      answer: $0428

review:
  - id: indexed
    question: X holds 3. Which address does `sta $0400,x` store to?
    answer: $0403
  - id: row-24
    question: At which address does the bottom row of the screen (row 24) start?
    answer: $07c0
  - id: x-after-40
    question: >-
      A loop starts with `ldx #0` and ends with `inx`, `cpx #40`, `bne loop`. What is X after the
      loop?
    answer: 40
  - id: passes
    question: >-
      A loop starts with `ldx #0` and ends with `inx`, `cpx #40`, `bne loop`. How many times does
      its body run?
    answer: 40
---

## Recall

From lessons 1.3 and 2.2: how a loop that counts up decides to stop.

## Learn

### One instruction, forty cells

`sta $0400,x` stores A at `$0400` + X. Screen memory starts at `$0400`, so counting X upwards
walks along the top row of the screen, one character cell per step.

The screen is 25 rows of 40 cells, stored row after row: the top row is `$0400`–`$0427`, the
second row starts at `$0400` + 40 = `$0428`, and the last cell of the screen is `$07E7`. In these lessons rows
and columns count from 0, just like X does: the top row is row 0.

The program in the editor puts screen code `$51`, a ball (●), into each of the 40 cells of row 0.

## Predict

Read the program in the editor before you run it. Line 5 is `lda #$51`.

## Run

Press **Assemble & run**. To see X when the loop ends, put a breakpoint on `rts` (line 10) and
press **Assemble & run** again: X is `$28`, although the last cell, `$0427`, was written with X =
`$27`.

To see where the extra 1 comes from, look at the last pass. Remove that breakpoint and put one on
`sta $0400,x` (line 6). A breakpoint there stops on every pass, 40 times, so tell it which pass
you want: type `x = $27` into **Stop at breakpoints only when**, under the C64's buttons, and press
**Assemble & run**. The C64 stops before the last store, and the note says it writes `$0427`. Step
three times, through `sta`, `inx` and `cpx`, and read the notes: `inx` turns `$27` into `$28`,
`cpx #40` finds them equal, and `bne` will not branch.

Empty the field again and press **Assemble & run**: without a condition, the breakpoint stops on
the first pass, with X = 0.

## Modify

Change one number so the row is drawn on the second screen line instead. (A row is 40 cells.)

## Make

Now write it yourself: fill the bottom row of the screen with hearts. A heart (♥) is screen code
`$53`.
