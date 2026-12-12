---
title: Screen memory
introduces:
  addresses: [$0400]

predictions:
  - id: h-code
    question: What byte does the program store at `$0400`?
    answer: $08
    measure: { kind: memory, address: $0400 }
    explain: >-
      H is the 8th letter, and screen codes number the letters from A = 1. It is not the ASCII
      code of H (`$48`): the C64 numbers its characters its own way.
  - id: bang-code
    question: And at `$0402`, for the `!`?
    answer: $21
    measure: { kind: memory, address: $0402 }
    explain: >-
      Space, digits and punctuation keep their ASCII numbers, `$20` to `$3F`, so `!` is `$21`.
      Only the letters (and `@ [ £ ] ↑ ←`) moved, to `$00`–`$1F`.

exercises:
  run:
    starter: hi.asm
    checks:
      - id: hi
        title: The top left corner says HI!
        kind: text
        at: $0400
        equals: hi!
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0403-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: hi-row2.asm
    checks:
      - id: hi
        title: Row 2 starts with HI!
        kind: text
        at: $0450
        equals: hi!
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except: $0450-$0452
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - The characters stay the same; the three addresses in the `sta` instructions change.
      - check: hi
        text: >-
          Row 2 starts 2 × 40 = 80 cells after `$0400`. 80 is `$50`, so its first cell is
          `$0450`. The next two cells follow it.
      - check: rest
        text: >-
          Something was written outside row 2's first three cells. The check's message says which
          cells changed; compare them with the addresses in your `sta` instructions.

  make:
    starter: ok.asm
    solution: ok-solution.asm
    checks:
      - id: ok
        title: The bottom right corner says OK
        kind: text
        at: $07e6
        equals: ok
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except: $07e6-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Two characters, so two `lda`/`sta` pairs, like the program you ran. The K goes in the
        very last cell of the screen.
      - check: ok
        text: >-
          The last cell of the screen is row 24, column 39: `$0400` + 24 × 40 + 39 = `$0400` + 999
          = `$07E7`. The O goes in the cell before it.
      - check: rest
        text: >-
          A character landed in the wrong cell; the check's message says which. 999 in hex is
          `$03E7`.
      - diagnostic: uppercase-text
        text: >-
          Write the letters in lower case: `'o'` and `'k'`. The C64 shows them as capitals; a
          capital in the source gives a graphics character.

quiz:
  recall:
    - id: lda-zp
      question: '`lda $fb` loads A with …'
      choices: [the number $FB, the byte stored at $00FB]
      answer: the byte stored at $00FB
    - id: size
      question: How many bytes does `sta $0400` take?
      answer: 3

review:
  - id: screen-start
    question: At which address does screen memory start?
    answer: $0400
  - id: screen-end
    question: What is the address of the last cell of the screen?
    answer: $07e7
  - id: row-1
    question: At which address does row 1 of the screen start?
    answer: $0428
  - id: code-a
    question: What is the screen code of the letter A?
    answer: 1
  - id: code-space
    question: What is the screen code of a space?
    answer: $20
  - id: row-width
    question: How many characters wide is a screen row?
    answer: 40
---

## Recall

From lesson 1.2.

## Learn

### A thousand cells

The screen shows 25 rows of 40 characters. Each of the 1000 character cells is one byte in
**screen memory**, `$0400`–`$07E7`, stored row after row: row 0 is `$0400`–`$0427`, row 1
starts at `$0428`, and so on. Rows and columns count from 0, so the cell in row _r_, column _c_
is at

> `$0400` + _r_ × 40 + _c_

Row 2 starts at `$0400` + 80 = `$0450`; the bottom row, row 24, starts at `$0400` + 960 =
`$07C0`. ([C64-Wiki, Screen RAM](https://www.c64-wiki.com/wiki/Screen_RAM).) Store a byte there
and the character appears at once; nothing else needs to be done.

### Screen codes

The byte in a cell is a **screen code**: the number of a character in the C64's character set.
It is not ASCII:

| Characters                      | Screen codes                                   |
| ------------------------------- | ---------------------------------------------- |
| `@`, A to Z                     | `$00`, `$01` to `$1A` (A = 1, B = 2, … Z = 26) |
| space                           | `$20`                                          |
| `! " # …` and the digits 0 to 9 | `$21`–`$2F`, `$30`–`$39`, as in ASCII          |

Full table: [sta.c64.org, screen codes](https://sta.c64.org/cbm64scr.html). The tests of this
course check these against the C64's character ROM.

### Let the assembler look them up

After `.enc "screen"`, a character in quotes stands for its screen code: `lda #'h'` is
`lda #$08`. Write letters in **lower case**: the character set the C64 starts with has capitals and
graphics but no lower case, and lower-case source letters become those capitals. A capital in the source would become a graphics
character, so the assembler warns about it.

## Predict

Read the program. Line 3 switches to screen codes, so `'h'` is the screen code of H.

## Run

Press **Assemble & run** and look at the top left corner of the screen and at `$0400` in the
memory view.

## Modify

Move the greeting to the start of row 2, keeping it on one line.

## Make

Write OK in the bottom right corner of the screen, with the K in the very last cell.
