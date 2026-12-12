---
title: Pointers

predictions:
  - id: y-end
    question: What is Y when the program returns?
    answer: 40
    measure: { kind: register, register: y }
    explain: >-
      Y counts the cells, 0 to 39. After the last store `iny` makes it 40, `cpy #40` sets Z, and
      the loop ends.
  - id: last
    question: >-
      The last ball goes to `$04F0` + 39 = `$0517`. What is in `$0517` when the program returns?
    answer: $51
    measure: { kind: memory, address: $0517 }
    explain: >-
      `$04F0` + `$27` = `$0517`: the carry goes into the high byte, so the row goes on into page
      `$05` without a gap.
  - id: pointer
    question: What is in `$FB` when the program returns?
    answer: $F0
    measure: { kind: memory, address: $fb }
    explain: >-
      `sta ($fb),y` only reads the pointer. Y moves along the row; the pointer stays at the start
      of the row.

exercises:
  run:
    starter: pointer.asm
    checks:
      - id: row6
        title: Row 6 is filled with balls
        kind: memory
        range: $04f0-$0517
        equals: $51
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except: $04f0-$0517
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: two-rows.asm
    checks:
      - id: rows
        title: Rows 6 and 7 are filled with balls
        kind: memory
        range: $04f0-$053f
        equals: $51
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except: $04f0-$053f
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Row 7 starts right where row 6 ends. Y can go further than 40: change the number the loop
        compares Y with.
      - check: rest
        text: >-
          Two rows are 80 cells. If one cell too many or too few is filled, check the number in
          `cpy`.

  make:
    starter: column.asm
    solution: column-solution.asm
    checks:
      - id: top
        title: Row 0, column 20, holds a ball
        kind: memory
        range: $0414
        equals: $51
      - id: middle
        title: Row 12, column 20, holds a ball
        kind: memory
        range: $05f4
        equals: $51
      - id: bottom
        title: Row 24, column 20, holds a ball
        kind: memory
        range: $07d4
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
            $0414,
            $043c,
            $0464,
            $048c,
            $04b4,
            $04dc,
            $0504,
            $052c,
            $0554,
            $057c,
            $05a4,
            $05cc,
            $05f4,
            $061c,
            $0644,
            $066c,
            $0694,
            $06bc,
            $06e4,
            $070c,
            $0734,
            $075c,
            $0784,
            $07ac,
            $07d4,
          ]
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        A loop over the rows, with X counting 25 down to 0. In each pass: `ldy #20` and store a
        ball with `sta ($fb),y`; then add 40 to the pointer with the 16-bit add of lesson 3.3.
      - check: middle
        text: >-
          Put a breakpoint on `sta ($fb),y` and press **Assemble & run**. Each stop is one row.
          Its note names the cell it will write: `$0414`, then `$043C`, `$0464`, …, 40 further
          each time. If it is not, look at the add: one `clc`, low byte first, then `adc #0` on the
          high byte.
      - check: count
        text: >-
          25 rows, 25 balls. Check that `ldx #25` comes before the loop label and `dex` with `bne`
          at the end of the loop.

quiz:
  recall:
    - id: row6
      question: What is the address of row 6 of the screen, `$0400` + 6 × 40?
      answer: $04f0
    - id: add40
      question: >-
        `$FB`/`$FC` hold `$04F0`. After adding 40 (`$28`) as a 16-bit number, what does `$FB`
        hold?
      answer: $18

review:
  - id: indy
    question: >-
      `$FB` holds `$00` and `$FC` holds `$05`. Y is 3. Which address does `sta ($fb),y` write to?
    answer: $0503
  - id: carry
    question: >-
      `$FB` holds `$F0` and `$FC` holds `$04`. Y is `$20`. Which address does `sta ($fb),y` write
      to?
    answer: $0510
  - id: order
    question: In a pointer, which byte comes first, in the lower address?
    choices: [the low byte, the high byte]
    answer: the low byte
  - id: register
    question: Which register is added to the pointer in `sta ($fb),y`?
    choices: [Y, X, A]
    answer: Y
  - id: changes
    question: Does `sta ($fb),y` change the pointer in `$FB` and `$FC`?
    choices: ['yes', 'no']
    answer: 'no'
---

## Recall

From lesson 3.3.

## Learn

### An address in memory

`sta $0400,x` reaches the 256 bytes from `$0400` on, and no further: the address is part of the
instruction. To draw anywhere on the screen, the program needs an address it can change, so it
keeps the address in memory. Two cells of zero page hold it, low byte first, like the 16-bit
numbers of lesson 3.3. Such an address in memory is a **pointer**.

```
$00FB  $F0   ; low byte
$00FC  $04   ; high byte
```

Together they hold the address `$04F0`.

### Storing through a pointer

`sta ($fb),y` takes the address in `$FB` and `$FC`, adds Y, and stores A there. With `$04F0` in
the pointer and Y = 5, it stores into `$04F5`. The brackets say "the address stored at". It
works only with zero page and only with Y (`lda ($fb),y` reads the same way).

Y is added to all 16 bits: `$04F0` + `$20` = `$0510`. The carry goes into the high byte, so a row
that crosses from page `$04` into page `$05` is no problem. Source:
[masswerk, 6502 instruction set](https://www.masswerk.at/6502/6502_instruction_set.html),
"Address Modes", "ind,Y".

### Moving the pointer

The instruction stays the same; change the pointer and it draws somewhere else. Add 40 to the
pointer, with the 16-bit add of lesson 3.3, and it points to the same column one row further down.

## Predict

Read the program. `$04F0` is the start of row 6.

## Run

Press **Assemble & run**: row 6 fills with balls.

Put a breakpoint on `sta ($fb),y` (line 11) and type `y = $10` into **Stop at breakpoints only
when**, under the C64's buttons. Press **Assemble & run**. The C64 stops on the pass with
Y = `$10`, and the note names the cell it writes: `$0500`, the address at `$FB` (`$04F0`) + Y. Type
`$FB` into the address field above the memory view: `$00FB` and `$00FC` hold `$F0` and `$04`, the
pointer. `sta ($fb),y` only reads it.

## Modify

Fill rows 6 and 7 with balls, with a change to one number.

## Make

Draw a column of balls down the middle of the screen: column 20, from row 0 to row 24. Start with
the pointer at `$0400` and move it down a row after each ball.
