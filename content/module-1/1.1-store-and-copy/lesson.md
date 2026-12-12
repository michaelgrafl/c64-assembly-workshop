---
title: Store and copy
introduces:
  instructions: [stx, sty, tax, tay, txa, tya]
  addresses: [$c000]

predictions:
  - id: x-after
    question: What does X hold when the program returns?
    answer: $02
    measure: { kind: register, register: x }
    explain: >-
      `tax` means "transfer A to X": X gets a copy of A, and the 7 it held is gone. The name
      reads from left to right: t(ransfer), from A, to X.
  - id: a-after
    question: And A?
    answer: $02
    measure: { kind: register, register: a }
    explain: A transfer copies. The source register keeps its value.
  - id: c000
    question: What byte is at `$C000` when the program returns?
    answer: $02
    measure: { kind: memory, address: $c000 }

exercises:
  run:
    starter: copy.asm
    checks:
      - id: border
        title: The border is red
        kind: memory
        range: $d020
        equals: $02
      - id: c000
        title: $C000 holds a copy of the colour
        kind: memory
        range: $c000
        equals: $02
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: copy-yellow.asm
    checks:
      - id: border
        title: The border is yellow
        kind: memory
        range: $d020
        equals: $07
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        The border gets whatever X holds. After `ldx #$07`, X is yellow; which line overwrites
        it?
      - check: border
        text: >-
          `tax` copies A into X. The opposite direction, X into A, is `txa`, and it leaves X
          alone.

  make:
    starter: y-to-x.asm
    solution: y-to-x-solution.asm
    checks:
      - id: border
        title: The border is green
        kind: memory
        range: $d020
        equals: $05
      - id: x
        title: X holds the colour from Y
        kind: register
        register: x
        equals: $05
      - id: uses-tax
        title: X gets the colour by a transfer
        kind: uses
        instruction: tax
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        There is no instruction that copies Y straight into X. Which register can receive a copy
        of Y, and also hand a copy to X?
      - check: uses-tax
        text: >-
          Loading X with the number 5 would colour the border, but the task is to copy whatever Y
          holds. Copy Y into A first, then A into X.
      - check: border
        text: >-
          Press ❚▶ Step at the top of the editor (Assemble & step), then Step through your code
          watching the register boxes. Your transfers must come after `ldx #$00`, or that load
          overwrites X again, and before `stx $d020`.

quiz:
  recall:
    - id: sta-copies
      question: '`lda #$07` and then `sta $d020`. What does A hold afterwards?'
      answer: $07
    - id: background
      question: Which address holds the background colour?
      answer: $d021

review:
  - id: tax
    question: Which instruction copies A into X?
    answer: tax
  - id: tya
    question: Which instruction copies Y into A?
    answer: tya
  - id: no-txy
    question: How do you copy X into Y?
    choices: [txy, txa then tay, tax then tay]
    answer: txa then tay
  - id: stx
    question: Which instruction stores X into memory?
    answer: stx
  - id: transfer-source
    question: After `tax`, what is in A?
    choices: [the same as before, zero, the old value of X]
    answer: the same as before
---

## Recall

From lessons 0.2 and 0.3.

## Learn

### Every register can store

`stx $d020` stores X, and `sty $d020` stores Y, just as `sta` stores A. Each copies its register
into memory and leaves the register as it was.

### Copying between registers

Four one-byte instructions copy one register into another:

| Instruction | Copies   |
| ----------- | -------- |
| `tax`       | A into X |
| `tay`       | A into Y |
| `txa`       | X into A |
| `tya`       | Y into A |

Read the name from left to right: **t**ransfer, from, to. The source keeps its value; only the
destination changes. There is no `txy` or `tyx`: to get from X to Y you go through A. A is the
register the 6502 calculates with (module 3), while X and Y are mostly used for counting and
indexing (module 2), so values are often moved between them.

A transfer is one byte long and takes 2 cycles
([masswerk, 6502 instruction set](https://www.masswerk.at/6502/6502_instruction_set.html)).

### Free RAM at `$C000`

`$C000`–`$CFFF` is 4 KB of RAM that BASIC does not use
([C64-Wiki, Memory Map](https://www.c64-wiki.com/wiki/Memory_Map): "Free machine language program
storage area"), a safe place to keep values. Find `$C000` in the memory view to see what your
program stored there.

## Predict

Read the program. A and X are loaded with different colours before `tax`.

## Run

This time, watch the program one instruction at a time:

1. Press **❚▶ Step** at the top of the editor (Assemble & step). The C64 starts the program and
   pauses before its first instruction, `lda #$02`.
2. Press **Step** under the C64 screen. The CPU runs one instruction and stops at the next, which
   is highlighted. The note under it says what the last step changed and what the next
   instruction will do.

Step on to `rts` and watch A and X: which one changes at `tax`? **◀ Back** undoes a step if you
want to see one again, and ▶ lets the program finish.

To start further on in a longer program, use a **breakpoint**: click the line number of an
instruction, say `tax` (line 6). A red dot appears in front of it. Press **Assemble & run**: the
C64 stops just before `tax`, and you can Step from there. Click the line number again to remove the
breakpoint. (Pressing Step after a plain Assemble & run does not help: by then your program has
long returned, and Step walks through BASIC instead, in the ROM.)

## Modify

Change one instruction so that the border becomes yellow instead.

## Make

This program colours the border with X, but the colour you want is in Y. Add code that copies Y
into X, without loading any new number.
