---
title: 'Your first store: the border'
introduces:
  instructions: [sta]
  addresses: [$d020, $d021]

predictions:
  - id: a-after
    question: What does A hold when the program returns to BASIC?
    answer: $02
    measure: { kind: register, register: a }
    explain: >-
      `sta` copies A into memory; it does not empty A. A still holds `$02`, and so does the border
      register.
  - id: address-bytes
    question: >-
      `sta $d020` is stored at `$0812` as three bytes: the code `$8D` and then the address, which
      takes two bytes, `$D0` and `$20`, in an order this lesson has not told you. Guess: what byte
      is at `$0813`?
    answer: $20
    measure: { kind: memory, address: $0813 }
    explain: >-
      The 6502 stores addresses **low byte first**: `$D020` is stored as `$20 $D0`. Look at the
      bytes next to line 5 in the editor. You will see this order in every address from now on.

exercises:
  run:
    starter: border.asm
    checks:
      - id: border
        title: The border is red
        kind: memory
        range: $d020
        equals: $02
      - id: background
        title: The background has not changed
        kind: unchanged
        range: $d021
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: background.asm
    checks:
      - id: background
        title: The background is red
        kind: memory
        range: $d021
        equals: $02
      - id: border
        title: The border has not changed
        kind: unchanged
        range: $d020
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - The colour stays the same; what changes is where it is stored.
      - check: border
        text: >-
          The program still stores to `$D020`, the border. The background colour register is the
          next address.
      - check: background
        text: The background colour register is `$D021`.

  make:
    starter: colours.asm
    solution: colours-solution.asm
    checks:
      - id: border
        title: The border is black
        kind: memory
        range: $d020
        equals: $00
      - id: background
        title: The background is white
        kind: memory
        range: $d021
        equals: $01
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        You need two stores: one to `$D020` and one to `$D021`. Each needs the right colour in A
        first, so load A again between them.
      - check: border
        text: Black is colour 0, and the border is `$D020`.
      - check: background
        text: White is colour 1, and the background is `$D021`.
      - diagnostic: bad-addressing-mode
        text: >-
          `sta` has no `#` form: it stores into an address, so write `sta $d020`, without `#`.
      - diagnostic: missing-hash
        text: >-
          Without `#`, the assembler reads the number as an address and loads whatever is stored
          there. Put `#` in front of the number in `lda`.

quiz:
  recall:
    - id: lda
      question: Which instruction puts a number into A?
      choices: [lda, ldx, rts]
      answer: lda
    - id: io
      question: In which address range are the C64's chips reached?
      choices: [$0400-$07E7, $C000-$CFFF, $D000-$DFFF]
      answer: $D000-$DFFF

review:
  - id: border
    question: Which address holds the border colour?
    answer: $d020
  - id: background
    question: Which address holds the background colour?
    answer: $d021
  - id: sta
    question: Which instruction stores A into memory?
    answer: sta
  - id: red
    question: Which colour number is red?
    answer: 2
  - id: low-byte-first
    question: '`sta $d020` is stored as three bytes. What are the two bytes of the address, in order?'
    choices: [$D0 $20, $20 $D0]
    answer: $20 $D0
  - id: a-after-sta
    question: '`lda #$07` and then `sta $d020`. What does A hold afterwards?'
    answer: $07
---

## Recall

From lesson 0.2.

## Learn

### Storing

`sta $d020` **stores** A into memory at address `$D020`. There is no `#`, because `$D020` is not
a number to use but the address of a cell. Storing copies: A keeps its value.

### `$D020` is not ordinary memory

`$D020` is in the `$D000`–`$DFFF` range, where the C64's chips are reached. It belongs to the
VIC-II, the video chip: whatever you store at `$D020` becomes the colour of the screen border,
straight away. `$D021` is the background colour. Such cells are called **registers** too, but
they are the chip's registers, not the CPU's.

The colour stays after your program has returned: nothing in BASIC sets it back. The border and
background registers are described on
[sta.c64.org, C64 memory map](https://sta.c64.org/cbm64mem.html) ("Border color (only bits
#0-#3)").

### Sixteen colours

| Number | Colour | Number     | Colour      |
| ------ | ------ | ---------- | ----------- |
| 0      | black  | 8          | orange      |
| 1      | white  | 9          | brown       |
| 2      | red    | 10 (`$0A`) | light red   |
| 3      | cyan   | 11 (`$0B`) | dark grey   |
| 4      | purple | 12 (`$0C`) | grey        |
| 5      | green  | 13 (`$0D`) | light green |
| 6      | blue   | 14 (`$0E`) | light blue  |
| 7      | yellow | 15 (`$0F`) | light grey  |

Source: [C64-Wiki, Color](https://www.c64-wiki.com/wiki/Color). After switching on, the border is
light blue (14) and the background blue (6).

Sixteen colours need only four bits, and the colour registers only keep those. Look at `$D020`
in the memory view and you will see `$FE` for light blue: the upper four bits are not stored and
read as 1s, so only the right-hand digit, `E`, is the colour. The checks look at that digit only.

## Predict

The program loads A with 2 and stores it at `$D020`.

## Run

Press **Assemble & run** and watch the border. Then look at the bytes the editor shows next to
`sta $d020`.

## Modify

Change one number so that the background turns red instead of the border.

## Make

The module project: write a program that makes the border black and the background white.
