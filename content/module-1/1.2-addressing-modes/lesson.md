---
title: 'With or without #'
introduces:
  addresses: [$fb]

predictions:
  - id: a-end
    question: What does A hold when the program returns?
    answer: $05
    measure: { kind: register, register: a }
    explain: >-
      Line 6 sets A to 0, but line 7 has no `#`: it loads the byte stored at `$00FB`, which line 5
      put there.
  - id: next-byte
    question: >-
      `sta $fb` starts at `$0812`. What byte is at `$0814`? (Hint: which instruction starts
      there, and how is it stored?)
    answer: $A9
    measure: { kind: memory, address: $0814 }
    explain: >-
      A zero-page address is one byte, so `sta $fb` takes two bytes, `$0812` and `$0813`. The next
      instruction, `lda #$00`, starts at `$0814` with its code `$A9`, which you met in lesson 0.2.

exercises:
  run:
    starter: modes.asm
    checks:
      - id: border
        title: The border is green
        kind: memory
        range: $d020
        equals: $05
      - id: fb
        title: $00FB holds the colour
        kind: memory
        range: $fb
        equals: $05
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: modes-c000.asm
    checks:
      - id: c000
        title: $C000 holds the colour
        kind: memory
        range: $c000
        equals: $05
      - id: border
        title: The border is green
        kind: memory
        range: $d020
        equals: $05
      - id: fb
        title: $00FB is left alone
        kind: unchanged
        range: $fb
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - Two lines use `$fb`. Both must change, or the colour is stored in one place and loaded from another.
      - check: fb
        text: One of the two instructions still uses `$fb`.
      - check: border
        text: >-
          The colour must be loaded from the same address it was stored to. Check that `sta` and
          the second `lda` both say `$c000`.

  make:
    starter: red.asm
    solution: red-fixed.asm
    checks:
      - id: border
        title: The border is red
        kind: memory
        range: $d020
        equals: $02
      - id: background
        title: The background is black
        kind: memory
        range: $d021
        equals: $00
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - check: border
        text: >-
          Put a breakpoint on the line that is meant to load red, press Assemble & run, and read
          the note under the line. Then Step once: what does A hold?
      - check: border
        text: >-
          `lda $02` is a perfectly good instruction, so the assembler says nothing. What does it
          load: the number 2, or something else?
      - >-
        An instruction with `#` uses the number in it; without `#` it uses the byte stored at
        that address. Address `$0002` holds 0 here.

quiz:
  recall:
    - id: copy-x-a
      question: Which instruction copies X into A?
      answer: txa
    - id: free-ram
      question: Where does the 4 KB of RAM that BASIC leaves free start?
      answer: $c000

review:
  - id: immediate
    question: '`lda #$fb` loads A with …'
    choices: [the number $FB, the byte stored at $00FB]
    answer: the number $FB
  - id: zero-page
    question: '`lda $fb` loads A with …'
    choices: [the number $FB, the byte stored at $00FB]
    answer: the byte stored at $00FB
  - id: abs-size
    question: How many bytes does `lda $c000` take?
    answer: 3
  - id: zp-size
    question: How many bytes does `lda $fb` take?
    answer: 2
  - id: free-zp
    question: Which zero-page addresses do BASIC and the KERNAL leave unused? (the first one)
    answer: $fb
  - id: sta-imm
    question: Does `sta #$05` exist?
    choices: [yes, no]
    answer: no
---

## Recall

From lesson 1.1.

## Learn

### Three ways to name a byte

The same instruction can get its byte from different places. Where it gets the byte from is
called its **addressing mode**, and the assembler sees it from how you write the operand:

| Mode      | Example     | A gets                     | Bytes | Cycles |
| --------- | ----------- | -------------------------- | ----- | ------ |
| Immediate | `lda #$05`  | the number `$05`           | 2     | 2      |
| Absolute  | `lda $c000` | the byte stored at `$C000` | 3     | 4      |
| Zero page | `lda $fb`   | the byte stored at `$00FB` | 2     | 3      |

Byte and cycle counts: [masswerk, 6502 instruction set](https://www.masswerk.at/6502/6502_instruction_set.html).
A cycle is one tick of the CPU's clock; the C64 runs about a million of them per second.

**Zero page** is the first 256 bytes of memory, `$0000`–`$00FF`. Their addresses fit in one
byte, so the instruction is one byte shorter and one cycle faster. The assembler picks zero page
by itself whenever the address is `$FF` or less. Most of zero page is used by BASIC and the
KERNAL; `$FB`–`$FE` are left unused
([C64-Wiki, Zeropage](https://www.c64-wiki.com/wiki/Zeropage)), so those four are safe for your
programs.

`sta` has no immediate mode: it always stores into an address, so `sta #$05` is an error.

### The missing `#`

`lda $02` is a correct instruction: it loads the byte at address `$0002`. If you meant the number
2, the assembler cannot know. It warns you when you write a decimal number without `#`
(`lda 2`), because a decimal address is unusual, but not for `lda $02`. A forgotten `#` is one of
the most common 6502 bugs.

## Predict

Read the program. Lines 6 and 7 both load A, one with `#` and one without.

## Run

Press **Assemble & run**. Compare the bytes next to `sta $fb` and `sta $d020` in the editor: the
zero-page store is one byte shorter.

## Modify

Keep the colour in free RAM at `$C000` instead of in zero page.

## Make

A debugging exercise. This program should make the background black and the border red, but the
border comes out black too. Find the bug with the debugger: put a breakpoint on the first
instruction, press **Assemble & run**, and Step through the program, watching A. Then fix it.
