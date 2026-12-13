---
title: Masks
introduces:
  instructions: [and, ora, eor]

predictions:
  - id: col-20
    question: >-
      What byte is at `$D814`, the colour cell of the ball in column 20, when the program returns?
      Answer in hex.
    answer: $F4
    measure: { kind: memory, address: $d814 }
    explain: >-
      20 is `$14`, `%00010100`. `and #$0f` keeps the low 4 bits, `%0100`, which is 4: purple. The
      F is colour RAM's upper four bits, which are not stored and read as 1s (lesson 1.4). A
      program that reads a colour back needs `and #$0f` once more.
  - id: and-count
    question: 'How many times does line 8, `and #$0f`, run?'
    answer: 40
    measure: { kind: executions, line: 8 }
  - id: a-end
    question: What is in A when the program returns?
    answer: $07
    measure: { kind: register, register: a }
    explain: >-
      The last `and` ran with X = 39, `$27`. Its low 4 bits are 7. Nothing after it changes A.

exercises:
  run:
    starter: rainbow.asm
    checks:
      - id: balls
        title: Row 0 is filled with ●
        kind: memory
        range: $0400-$0427
        equals: $51
      - id: colours
        title: Columns 0–15 have the colours 0 to 15
        kind: memory
        range: $d800-$d80f
        equals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
      - id: colours-2
        title: Columns 16–31 have the colours 0 to 15 again
        kind: memory
        range: $d810-$d81f
        equals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
      - id: colours-3
        title: Columns 32–39 have the colours 0 to 7
        kind: memory
        range: $d820-$d827
        equals: [0, 1, 2, 3, 4, 5, 6, 7]
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0428-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: rainbow8.asm
    checks:
      - id: balls
        title: Row 0 is filled with ●
        kind: memory
        range: $0400-$0427
        equals: $51
      - id: colours
        title: Columns 0–19 have the colours 0 to 7, 0 to 7, 0 to 3
        kind: memory
        range: $d800-$d813
        equals: [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3]
      - id: colours-2
        title: Columns 20–39 go on the same way
        kind: memory
        range: $d814-$d827
        equals: [4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7]
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - The mask in `and` decides which bits of the column number are kept.
      - check: colours
        text: >-
          0 to 7 needs 3 bits, `%111`. Which mask keeps only the low 3 bits? In hex it is a single
          digit.

  make:
    starter: reverse.asm
    solution: reverse-solution.asm
    checks:
      - id: reversed
        title: Every cell of row 1 is reversed
        kind: count
        range: $0428-$044f
        values: $00-$7f
        max: 0
      - id: same
        title: Row 1 still shows the same characters
        kind: unchanged
        range: $0428-$044f
        mask: $7f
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
      - >-
        A loop over the 40 cells of row 1, `$0428`–`$044F`: load each cell with `lda $0428,x`,
        flip bit 7, and store it back to the same cell.
      - check: reversed
        text: >-
          Bit 7 is `%10000000`, `$80`. `eor #$80` flips it. If some cells are right and others not,
          put a breakpoint on `rts`, press **Assemble & run** and type `$0428` into the memory
          view's address field: every byte of row 1 should be `$80` or more.
      - check: same
        text: >-
          A cell may only get bit 7 flipped; the other 7 bits must stay as they were. Load each
          cell, change it with `eor`, and store the result back to the cell it came from.
      - check: rest
        text: >-
          Only row 1 may change. Row 1 starts 40 (`$28`) cells after `$0400`; are both the `lda`
          and the `sta` at `$0428,x`?
      - check: returns
        text: >-
          A loop that never ends: is `inx`, `cpx #40`, `bne loop` at the end of the loop?

quiz:
  recall:
    - id: low-byte
      question: What is the low byte of `$0518`?
      answer: $18
    - id: reverse
      question: What do you add to a screen code to get the reversed character?
      answer: $80

review:
  - id: and-keeps
    question: 'A holds `$D7`. After `and #$0f`, what is in A?'
    answer: $07
  - id: ora-sets
    question: 'A holds `$01`. After `ora #$80`, what is in A?'
    answer: $81
  - id: eor-flips
    question: 'A holds `$81`. After `eor #$80`, what is in A?'
    answer: $01
  - id: which-flips
    question: Which instruction flips the bits that are 1 in the mask?
    answer: eor
  - id: and-rule
    question: After `and`, a bit of A is 1 when …
    choices: [both bits are 1, either bit is 1, the two bits differ]
    answer: both bits are 1
  - id: low-nibble
    question: Which mask keeps only the low 4 bits of A?
    answer: $0f
---

## Recall

From lessons 3.3 and 2.6.

## Learn

### Three ways to combine bits

`and`, `ora` and `eor` combine A with a number bit by bit, each bit on its own, and put the result
in A. The number is called the **mask**, because it decides which bits of A are touched.

| Instruction | A bit is 1 afterwards when … | A = `%10101100` gives |
| ----------- | ---------------------------- | --------------------- |
| `and #$0f`  | both bits are 1              | `%00001100`           |
| `ora #$0f`  | either bit is 1              | `%10101111`           |
| `eor #$0f`  | the two bits differ          | `%10100011`           |

So where the mask has a 1, `and` keeps the bit of A, `ora` sets it and `eor` flips it. Where the
mask has a 0, `and` clears the bit, and `ora` and `eor` leave it alone.

The mask here, `$0F`, is `%00001111`. Like `lda`, all three also take an address, and they set Z
and N from the new A. Source:
[masswerk, 6502 instruction set](https://www.masswerk.at/6502/6502_instruction_set.html), "AND",
"ORA", "EOR"; the tests of this course check the examples in the emulator.

### What masks are for

- **Colour registers.** They keep only 4 bits, and `$D020` reads as `$FE` (lesson 0.3).
  `lda $d020` then `and #$0f` gives `$0E`, just the colour.
- **Reversed characters.** Bit 7 of a screen code means "reversed" (lesson 2.6). `ora #$80` makes
  a character reversed, `and #$7f` makes it normal, and `eor #$80` swaps the two.
- **Counting round.** A number counting up, masked with `and #$0f`, goes 0 to 15, then 0 to 15
  again: the low 4 bits are what is left over after dividing by 16. With a mask of 1s on the right
  this works for 2, 4, 8, 16 and so on, with no loop of subtractions as in lesson 3.2.

## Predict

Read the program. The colour of each ball is its column number, masked.

## Run

Press **Assemble & run**. Row 0 shows balls in all 16 colours, then the colours again. Three balls
seem to be missing: in columns 6, 22 and 38 the colour is 6, blue, the same as the background.

To watch the mask, put a breakpoint on `and #$0f` (line 8), type `x = $14` into **Stop at
breakpoints only when**, under the C64's buttons, and press **Assemble & run**. A holds `$14`, the
column number 20. The note on `and` shows the result it is about to make, `$04`. Press **Step** to
see A change.

## Modify

Change one number so that the colours go 0 to 7 and then start again: five times across the row.

## Make

Row 1 of the screen still shows the line BASIC printed when the C64 started, the one that says
COMMODORE 64 BASIC V2 between two groups of stars. Show the whole row in reverse: flip bit 7 of all 40 cells, the
spaces too.
