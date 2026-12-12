---
title: Counting in hex and binary

quiz:
  learn:
    - id: bits-in-byte
      question: How many bits are in a byte?
      answer: 8
    - id: bin-5
      question: What is `%00000101` in decimal?
      answer: 5
      notation: decimal
      explain: The bits worth 4 and 1 are set; 4 + 1 = 5.
    - id: bin-128
      question: What is `%10000000` in decimal?
      answer: 128
      notation: decimal
      explain: Only the leftmost bit is set, and it is worth 128.
    - id: byte-max
      question: What is the largest number one byte can hold, in decimal?
      answer: 255
      notation: decimal
      explain: >-
        All eight bits set: 128 + 64 + 32 + 16 + 8 + 4 + 2 + 1 = 255. With 0 that makes 256
        different values.
    - id: hex-0f
      question: What is `$0F` in decimal?
      answer: 15
      notation: decimal
    - id: hex-10
      question: What is `$10` in decimal?
      answer: 16
      notation: decimal
      explain: >-
        The left digit counts sixteens, so `$10` is one sixteen and no ones. It comes right after
        `$0F` (15).
    - id: hex-c8
      question: What is `$C8` in decimal?
      answer: 200
      notation: decimal
      explain: C is 12, so `$C8` is 12 × 16 + 8 = 192 + 8 = 200.
    - id: dec-40
      question: What is 40 in hex?
      answer: $28
      notation: hex
      explain: 40 is two sixteens (32) and 8 more, so `$28`.
    - id: bin-to-hex
      question: What is `%01011010` in hex?
      answer: $5a
      notation: hex
      explain: Split it into two groups of four bits. `0101` is 5 and `1010` is A, so `$5A`.
    - id: hex-to-bin
      question: What is `$0F` in binary (eight bits)?
      answer: '%00001111'
      notation: binary
      explain: The left digit 0 is `0000`, the right digit F is `1111`.
    - id: hex-0400
      question: What is `$0400` in decimal?
      answer: 1024
      notation: decimal
      explain: >-
        Four hex digits: `$0400` is 4 × 256, because the third digit from the right counts
        256s (16 × 16). 4 × 256 = 1024.

review:
  - id: hex-ff
    question: What is `$FF` in decimal?
    answer: 255
    notation: decimal
  - id: bits-per-hex-digit
    question: How many bits does one hex digit stand for?
    answer: 4
  - id: hex-20
    question: What is `$20` in decimal?
    answer: 32
    notation: decimal
  - id: dec-16
    question: What is 16 in hex?
    answer: $10
    notation: hex
  - id: notation
    question: In this course, how is the number `%1010` written?
    choices: [in decimal, in hex, in binary]
    answer: in binary
---

## Learn

### Bits and bytes

A computer stores everything as **bits**, each of them either 0 or 1. The C64 handles bits in
groups of eight, called **bytes**. Every memory cell holds one byte, and so do almost all of the
registers inside its CPU (lesson 0.2).

A byte written in binary has eight digits. Each position is worth twice the one to its right:

| Bit   | 7   | 6   | 5   | 4   | 3   | 2   | 1   | 0   |
| ----- | --- | --- | --- | --- | --- | --- | --- | --- |
| Worth | 128 | 64  | 32  | 16  | 8   | 4   | 2   | 1   |

To read a binary number, add up the worth of every bit that is 1. `%00000101` has bits 2 and 0
set: 4 + 1 = 5. With all eight bits set you get 255, so one byte holds a number from 0 to 255.
That limit will matter in every program you write.

### Hexadecimal

Binary shows every bit but is long to write. Decimal is short but hides the bits. Hexadecimal
(hex) is the compromise everyone uses on the C64: base 16, with the digits 0–9 and then A–F for
10–15.

One hex digit stands for exactly four bits, half a byte, which is called a **nibble**. So a byte is
always two hex digits:

| Bits | Hex | Bits | Hex |
| ---- | --- | ---- | --- |
| 0000 | 0   | 1000 | 8   |
| 0001 | 1   | 1001 | 9   |
| 0010 | 2   | 1010 | A   |
| 0011 | 3   | 1011 | B   |
| 0100 | 4   | 1100 | C   |
| 0101 | 5   | 1101 | D   |
| 0110 | 6   | 1110 | E   |
| 0111 | 7   | 1111 | F   |

`%10100101` splits into `1010` (A) and `0101` (5), so it is `$A5`. To get decimal, multiply the
left digit by 16 and add the right one: `$A5` = 10 × 16 + 5 = 165.

### Addresses are two bytes

The C64 has 65 536 memory cells. Their numbers, the **addresses**, need 16 bits, which is four hex
digits: `$0000` to `$FFFF`. Each step to the left is worth 16 times more, so the digits count
4096s, 256s, 16s and ones. `$0400` is 4 × 256 = 1024.

You will see hex everywhere from now on: the register boxes, the memory view and the bytes next to
your code all show it. Converting in your head gets quick with practice, and you rarely need
decimal at all.

### How numbers are written here

The same way the assembler reads them:

- `$28` is hex,
- `%00101000` is binary,
- `40` is decimal.

All three are the same number, so `lda #40` and `lda #$28` are the same instruction. Answer the
questions below in the notation each one asks for.
