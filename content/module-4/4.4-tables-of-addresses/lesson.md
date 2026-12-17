---
title: Tables of addresses

predictions:
  - id: low
    question: What is in `$FB` when the program returns?
    answer: $E0
    measure: { kind: memory, address: $fb }
    explain: >-
      `lda rowlo,x` with X = 12 reads entry 12 of `rowlo`, counting from 0: `<$05E0`, which is
      `$E0`.
  - id: high
    question: What is in `$FC` when the program returns?
    answer: $05
    measure: { kind: memory, address: $fc }
    explain: >-
      The same X picks entry 12 of `rowhi`: `>$05E0`, which is `$05`. Row 12 starts at `$05E0`,
      `$0400` + 12 × 40.
  - id: cell
    question: >-
      The ball goes to `$05E0` + 20. What is in `$05F4` when the program returns?
    answer: $51
    measure: { kind: memory, address: $05f4 }
    explain: >-
      `$05E0` + `$14` = `$05F4`, the ball. Row 12, column 20 is the middle of the screen.

exercises:
  run:
    starter: table.asm
    checks:
      - id: ball
        title: Row 12, column 20, holds a ball
        kind: memory
        range: $05f4
        equals: $51
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except: $05f4
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: corner.asm
    checks:
      - id: ball
        title: The bottom right corner holds a ball
        kind: memory
        range: $07e7
        equals: $51
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e6
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - Two numbers change. The bottom row is row 24, the right-most column is column 39.
      - check: ball
        text: >-
          Put a breakpoint on `sta ($fb),y` and press **Assemble & run**. The note names the cell
          it will write; the bottom right corner is `$07E7`. If the row is wrong, check X; if the
          column is wrong, check Y.

  make:
    starter: diagonal.asm
    solution: diagonal-solution.asm
    checks:
      - id: top
        title: The top left corner holds a ball
        kind: memory
        range: $0400
        equals: $51
      - id: middle
        title: Row 12, column 12, holds a ball
        kind: memory
        range: $05ec
        equals: $51
      - id: bottom
        title: Row 24, column 24, holds a ball
        kind: memory
        range: $07d8
        equals: $51
      - id: count
        title: There are 25 balls on the screen
        kind: count
        range: $0400-$07e7
        values: $51
        min: 25
        max: 25
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except:
          [
            $0400,
            $0429,
            $0452,
            $047b,
            $04a4,
            $04cd,
            $04f6,
            $051f,
            $0548,
            $0571,
            $059a,
            $05c3,
            $05ec,
            $0615,
            $063e,
            $0667,
            $0690,
            $06b9,
            $06e2,
            $070b,
            $0734,
            $075d,
            $0786,
            $07af,
            $07d8,
          ]
      - id: yellow-top
        title: The ball in the top left corner is yellow
        kind: memory
        range: $d800
        equals: 7
      - id: yellow-middle
        title: The ball in row 12 is yellow
        kind: memory
        range: $d9ec
        equals: 7
      - id: yellow-bottom
        title: The ball in row 24 is yellow
        kind: memory
        range: $dbd8
        equals: 7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        A loop with X counting the rows from 0 to 24 (`cpx #25`). In each pass: point `$FB`/`$FC`
        to row X with the tables, copy X into Y with `txa` and `tay`, store the ball with
        `sta ($fb),y`; then add `$D4` to `$FC` and store the colour with the same Y.
      - check: middle
        text: >-
          Type `x = 12` into **Stop at breakpoints only when**, put a breakpoint on the first
          `sta ($fb),y` and press **Assemble & run**. The note should name `$05EC`: `$05E0` + 12.
      - check: yellow-middle
        text: >-
          The colour goes through the same pointer after `$D4` is added to its high byte: row 12's
          `$05` becomes `$D9`, and `$D9E0` + 12 is `$D9EC`. Use `clc` before the `adc`, and load
          the colour, 7, into A before the second `sta ($fb),y`.
      - check: count
        text: >-
          25 balls: rows 0 to 24. If there are more or fewer, check the number in `cpx` and that
          `ldx #0` is before the loop label.

quiz:
  recall:
    - id: data
      question: What do you write in front of single bytes to put them into a program, as in lesson 2.5?
      answer: .byte
    - id: lda-y
      question: >-
        `msg` is at `$0830`. Y is 3. Which address does `lda msg,y` read?
      answer: $0833

review:
  - id: low-op
    question: What is `<$05E0`?
    answer: $e0
  - id: high-op
    question: What is `>$05E0`?
    answer: $05
  - id: colour-offset
    question: >-
      A cell of the screen is at `$05F4`. Where is its colour in colour RAM?
    answer: $d9f4
  - id: colour-high
    question: >-
      What do you add to the high byte of a screen address to get the high byte of its colour RAM
      address?
    answer: $d4
  - id: two-tables
    question: >-
      The row addresses are kept in two tables, `rowlo` and `rowhi`. Which register picks the row
      in `lda rowlo,x`?
    choices: [X, Y, A]
    answer: X
  - id: entry
    question: Row 3 starts at `$0478`. What is entry 3 of `rowlo`?
    answer: $78
---

## Recall

From lesson 2.5.

## Learn

### Look it up

You have worked out the address of a row twice: by adding 40 in a loop (lesson 3.3) and with shifts
(lesson 3.5). The third way is to work out all 25 addresses once, when you write the program, and
keep them in a **table**. Then finding a row is a lookup: `lda table,x`.

### Low byte, high byte

An address is two bytes, and `lda` loads one. So the table is split in two: `rowlo` holds the low
bytes of the 25 addresses, `rowhi` their high bytes, in the same order. The same X picks the two
halves of one address:

```
ldx #12
lda rowlo,x   ; $E0
sta $fb
lda rowhi,x   ; $05
sta $fc       ; $FB/$FC: $05E0
```

The assembler splits the addresses for you. `<` gives the low byte of a number, `>` its high byte:
`<$05E0` is `$E0` and `>$05E0` is `$05`. Look at the bottom of the program: each `.byte` line holds
five rows.

### The colour of a cell

Colour RAM (lesson 1.4) has the same layout as the screen, starting at `$D800` instead of `$0400`.
So the colour of a cell is `$D800` − `$0400` = `$D400` higher than the cell itself. The low byte is
the same, and the high byte is `$D4` more: `$05F4` has its colour at `$D9F4`. The row tables work
for colour RAM too: store the character through the pointer, add `$D4` to the pointer's high byte,
and store the colour with the same Y.

## Predict

Read the program. Row 12 starts at `$0400` + 12 × 40 = `$05E0`.

## Run

Press **Assemble & run**: a ball appears in the middle of the screen.

Press **❚▶ Step** (Assemble & step) and **Step** through the program. On `lda rowlo,x` the note
says which address it reads: the table entry for row 12. Watch A: `$E0`, then `$05`. On
`sta ($fb),y` the note names the cell, `$05F4`.

## Modify

Put the ball into the bottom right corner of the screen instead.

## Make

Draw a yellow line of balls diagonally from the top left corner: in row 0 the ball goes into column
0, in row 1 into column 1, and so on to row 24, column 24. Colour each ball yellow (7) in colour RAM
as you go.
