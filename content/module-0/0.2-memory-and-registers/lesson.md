---
title: Memory and registers
introduces:
  instructions: [lda, ldx, ldy, rts]
  addresses: [$0810]

predictions:
  - id: x-box
    question: >-
      Line 5 loads X with 200. The register boxes show hex: what will the X box show when your
      program ends?
    answer: $C8
    measure: { kind: register, register: x }
    explain: >-
      200 = 12 × 16 + 8 = `$C8`. It is the same byte, written differently.
  - id: y-box
    question: Line 6 loads Y with `%00001111`. What will the Y box show then?
    answer: $0F
    measure: { kind: register, register: y }
  - id: program-byte
    question: >-
      `ldx #200` is stored at `$0812` as two bytes: `$A2`, the code for `ldx #`, and then the
      number. What byte is at `$0813`?
    answer: $C8
    measure: { kind: memory, address: $0813 }
    explain: >-
      The number you wrote as 200 is stored as the byte `$C8`, right after the instruction code.
      Your program is nothing but bytes in memory; the CPU reads them from `$0810` on.

exercises:
  run:
    starter: regs.asm
    checks:
      - id: a
        title: A holds $05
        kind: register
        register: a
        equals: $05
      - id: x
        title: X holds 200
        kind: register
        register: x
        equals: 200
      - id: y
        title: Y holds %00001111
        kind: register
        register: y
        equals: $0f
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: regs100.asm
    checks:
      - id: x
        title: X holds 100
        kind: register
        register: x
        equals: 100
      - id: a
        title: A still holds $05
        kind: register
        register: a
        equals: $05
      - id: y
        title: Y still holds %00001111
        kind: register
        register: y
        equals: $0f
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - Only the line that loads X needs to change.
      - check: x
        text: >-
          The check shows X in hex. 100 is `$64`. You can write the number either way, `#100` or
          `#$64`: both give the same byte.
      - diagnostic: missing-hash
        text: >-
          Without `#`, the assembler reads the number as an address and loads whatever is stored
          there. Put `#` in front of the number.

  make:
    starter: three.asm
    solution: three-solution.asm
    checks:
      - id: a
        title: A holds 255
        kind: register
        register: a
        equals: 255
      - id: x
        title: X holds 128
        kind: register
        register: x
        equals: 128
      - id: y
        title: Y holds 16
        kind: register
        register: y
        equals: 16
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        You need one load per register, like the program you ran: `lda`, `ldx` and `ldy`, each
        with `#` and a number, and `rts` last.
      - check: a
        text: 255 is the largest byte, `$FF`. The check shows registers in hex.
      - check: x
        text: 128 is `$80`, or `%10000000`.
      - check: y
        text: 16 is `$10`, one sixteen and no ones.
      - check: returns
        text: >-
          `rts` must be the last instruction. Anything after it never runs, and a program without
          it does not return to BASIC.
      - diagnostic: missing-hash
        text: >-
          Without `#`, the assembler reads the number as an address and loads whatever is stored
          there. Put `#` in front of the number.

quiz:
  recall:
    - id: c8
      question: What is `$C8` in decimal?
      answer: 200
      notation: decimal
    - id: f-binary
      question: What is `%00001111` in hex?
      answer: $0f
      notation: hex

review:
  - id: lda-imm
    question: Which instruction loads a number into A?
    choices: [lda, ldx, rts]
    answer: lda
  - id: rts
    question: Which instruction ends a program and returns to BASIC?
    answer: rts
  - id: screen-start
    question: At which address does screen memory start?
    answer: $0400
  - id: free-ram
    question: Which 4 KB block of RAM does BASIC leave free for your programs? (its first address)
    answer: $c000
  - id: io-area
    question: In which address range are the C64's chips (video, sound, ...) reached?
    choices: [$0000-$00FF, $0400-$07E7, $D000-$DFFF, $E000-$FFFF]
    answer: $D000-$DFFF
---

## Recall

Two conversions from lesson 0.1, to warm up.

## Learn

### 65 536 numbered cells

The C64's memory is 65 536 cells numbered `$0000` to `$FFFF`, each holding one byte. The CPU, a
6510 (a 6502 with a few extras), does nothing but read bytes from these cells, work on them and
write bytes back.

Not every address is ordinary memory. Some reach ROM, which holds programs built into the machine
(BASIC and the KERNAL, the operating system), and some reach the chips for video, sound and input.
The main areas, as BASIC leaves them after switching on:

| Addresses       | What is there                                                                  |
| --------------- | ------------------------------------------------------------------------------ |
| `$0000`–`$00FF` | Zero page: memory the CPU reaches fastest (lesson 1.2)                         |
| `$0100`–`$01FF` | The stack (module 4)                                                           |
| `$0400`–`$07E7` | Screen memory: 1000 bytes, one per character on screen (lesson 1.3)            |
| `$0801`–        | BASIC programs, and your program at `$0810`                                    |
| `$A000`–`$BFFF` | BASIC ROM                                                                      |
| `$C000`–`$CFFF` | 4 KB of RAM that BASIC does not use: free for your programs                    |
| `$D000`–`$DFFF` | The chips: video (VIC-II, `$D000`), sound (SID, `$D400`), colour RAM (`$D800`) |
| `$E000`–`$FFFF` | KERNAL ROM                                                                     |

Sources: [C64-Wiki, Memory Map](https://www.c64-wiki.com/wiki/Memory_Map) and
[sta.c64.org, C64 memory map](https://sta.c64.org/cbm64mem.html).

### Registers

The CPU keeps a few values inside itself, in **registers**. Three of them are yours to use:
**A** (the accumulator), **X** and **Y**, one byte each. Almost everything goes through them: to
put a number into memory, you first load it into a register and then store it.

The C64 pane shows the registers. Besides A, X and Y you see **PC**, the program counter: the
address of the next instruction, two bytes wide. SP and the flags come later.

### The first instructions

- `lda #$05` loads A with the number `$05`. The `#` means "this number"; lesson 1.2 shows what
  happens without it.
- `ldx` and `ldy` do the same for X and Y.
- `rts` ends the program and returns to BASIC.

`* = $0810` tells the assembler where in memory the program goes. The app puts a one-line BASIC
program `10 SYS 2064` in front of it (2064 is `$0810`), so typing `RUN` starts your code.
Everything after a `;` is a comment for you; the assembler ignores it.

### A program is bytes

The assembler turns each instruction into bytes: first a code for the instruction, then the
number. `lda #$05` becomes `$A9 $05`. The editor shows these bytes next to each line, and they are
in memory from `$0810` on, where the CPU reads them.

## Predict

Read the program in the editor before you run it. Lines 4 to 6 each write their number a different
way.

## Run

Your program is over in a tiny fraction of a second. Then BASIC carries on, and it uses A, X and
Y too, so after a plain run the register boxes show BASIC's values, not yours. To see what your
program leaves behind, stop the C64 just before it returns, with a **breakpoint**:

1. Click the line number of `rts` (line 7). A red dot appears in front of it.
2. Press **Assemble & run**. The C64 stops just before it runs `rts`: the line is highlighted, and
   the register boxes show what your program left in A, X and Y.

Compare them with your predictions. Then press ▶ under the C64 screen to let the program finish.
(Click the line number again to remove the breakpoint.)

Last, type `$0810` into the address box above the memory view and press Enter: the bytes there are
your program.

## Modify

Change one number so that X ends up holding 100 (decimal). A and Y should keep their values.

## Make

Now from an empty program: when it returns to BASIC, A must hold 255, X 128 and Y 16. Write the
numbers in any notation you like.
