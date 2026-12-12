---
title: Flags and branches
introduces:
  instructions: [inx, dex, iny, dey, inc, dec, bne, beq]

predictions:
  - id: inc-count
    question: How many times does line 5, `inc $0400`, run?
    answer: 5
    measure: { kind: executions, line: 5 }
  - id: bne-count
    question: How many times does line 7, `bne loop`, run?
    answer: 5
    measure: { kind: executions, line: 7 }
    explain: >-
      Once per pass, 5 times. It jumps back only 4 times: on the fifth pass `dex` makes X zero,
      Z is set, and `bne` lets the CPU carry on to `rts`.
  - id: cell
    question: >-
      Row 0 is empty before the program runs, so `$0400` holds a space, `$20`. What does it hold
      afterwards?
    answer: $25
    measure: { kind: memory, address: $0400 }
    explain: >-
      `$20` + 5 = `$25`, the screen code of `%`. That is what appears in the top left corner.

exercises:
  run:
    starter: five.asm
    checks:
      - id: cell
        title: The top left cell holds $25 (%)
        kind: memory
        range: $0400
        equals: $25
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0401-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: ten.asm
    checks:
      - id: cell
        title: The top left cell shows *
        kind: text
        at: $0400
        equals: '*'
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0401-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - The number X starts at is how many times the loop adds 1.
      - check: cell
        text: '`*` is screen code `$2A`, and the cell starts at `$20`. `$2A` − `$20` is 10.'

  make:
    starter: zero.asm
    solution: zero-solution.asm
    checks:
      - id: digit
        title: Row 0, column 1 shows 0
        kind: text
        at: $0401
        equals: '0'
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except: $0401
      - id: uses-dey
        title: The loop counts down with dey
        kind: uses
        instruction: dey
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Copy the shape of the program you ran: load the count, a labelled `inc`, a decrement,
        `bne` back to the label, `rts`. Use Y and `dey` instead of X and `dex`, and the cell
        `$0401`.
      - check: digit
        text: >-
          The cell starts as a space, `$20`, and the digit 0 is `$30`. How many times must it be
          increased? Give Y that number.
      - check: rest
        text: >-
          The loop increases the wrong cell; the check's message says which. Row 0, column 1 is
          `$0401`.
      - check: returns
        text: >-
          A loop that never ends: does the register that `bne` looks at ever reach 0? `bne` tests
          the flags set by the instruction just before it, so put `dey` right before `bne`.
      - diagnostic: undefined-symbol
        text: >-
          The label after `bne` must be spelt exactly as in its definition, without the colon:
          `loop:` is used as `bne loop`.

quiz:
  recall:
    - id: colour-ram
      question: At which address does colour RAM start?
      answer: $d800
    - id: zp-or-not
      question: '`lda $02` loads A with …'
      choices: [the number 2, the byte stored at $0002]
      answer: the byte stored at $0002

review:
  - id: bne
    question: '`bne` branches when the Z flag is …'
    choices: [set, clear]
    answer: clear
  - id: beq
    question: '`beq` branches when the Z flag is …'
    choices: [set, clear]
    answer: set
  - id: z-meaning
    question: The Z flag is set when the result of the last load, transfer, increment or decrement was …
    choices: [zero, negative, larger than 255]
    answer: zero
  - id: n-meaning
    question: The N flag is a copy of which bit of the result? (a number from 0 to 7)
    answer: 7
  - id: sta-flags
    question: Which flags does `sta` change?
    choices: [N and Z, none, all]
    answer: none
  - id: inc-ff
    question: '`inc` on a byte holding `$FF` gives …'
    answer: $00
  - id: dey
    question: Which instruction subtracts 1 from Y?
    answer: dey
---

## Recall

From lessons 1.2 and 1.4.

## Learn

### Flags

Besides A, X and Y, the CPU has a register of **flags**, single bits that describe the result of
the last instruction. The C64 pane shows them as `N V - B D I Z C`; a flag that is set lights up.
Two matter now:

- **Z** (zero) is set when the result was 0, and cleared otherwise.
- **N** (negative) is a copy of bit 7 of the result, so it is set for `$80`–`$FF`.

Loads (`lda`, `ldx`, `ldy`), transfers and the increments and decrements below set N and Z from the value they
produce. Stores do not change any flag
([masswerk, 6502 instruction set](https://www.masswerk.at/6502/6502_instruction_set.html)). The
flags stay as they are until an instruction that changes them runs.

### Counting by one

| Instruction               | Does                                                  |
| ------------------------- | ----------------------------------------------------- |
| `inx` / `iny`             | X + 1 / Y + 1                                         |
| `dex` / `dey`             | X − 1 / Y − 1                                         |
| `inc $0400` / `dec $0400` | the byte at the address + 1 / − 1, no register needed |

A byte wraps around: `$FF` + 1 is `$00` (and Z is set), `$00` − 1 is `$FF` (and N is set).

### Branches

A **branch** jumps to another place in the program, but only if a flag says so:

- `bne loop` jumps to `loop` if Z is clear ("not equal" to zero), else carries on below;
- `beq loop` jumps if Z is set.

`loop:` is a **label**: a name for the address of the line it is on. You never need to know that
address; the assembler works it out.

### A loop

Put a counter in X, do the work, `dex`, and `bne` back while X is not yet 0. Each time through
the loop body is called a **pass**; X counts how many are left. `dex` comes right before `bne` because
nothing in between may change Z: `bne` sees Z as the last instruction that changes it left it.

## Predict

Read the program. X starts at 5.

## Run

Put a breakpoint on `bne loop` (line 7) and press **Assemble & run**. The C64 stops there at the
end of the first pass. Look at X and at the Z flag, and read the note under the line: is the
branch taken? Then press ▶: the CPU runs one more pass and stops at the breakpoint again. Go on
until the note says the branch is not taken, and watch X and Z on the way. (Step works here too,
three instructions per pass.)

## Modify

Change one number so the top left cell ends up showing `*`, screen code `$2A`.

## Make

Write a loop that counts down with Y and turns the space in row 0, column 1 into the digit 0
(screen code `$30`).
