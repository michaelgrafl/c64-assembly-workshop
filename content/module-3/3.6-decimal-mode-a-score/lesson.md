---
title: 'Decimal mode: a score'
introduces:
  instructions: [sed, cld]

predictions:
  - id: score
    question: What is in `$FB` when the program returns?
    answer: $24
    measure: { kind: memory, address: $fb }
    explain: >-
      In decimal mode, `$19` + `$05` counts like 19 + 5 = 24, and the result is `$24`. Without
      `sed` it would be `$1E`.
  - id: digit
    question: What is in `$0400` when the program returns?
    answer: $32
    measure: { kind: memory, address: $0400 }
    explain: >-
      'The high digit of `$24` is 2. Four `lsr` move it down to `$02`, and `ora #$30` makes it'
      `$32`, the screen code of the digit 2.
  - id: d-end
    question: Is the D flag set when the program returns? (1 = set, 0 = clear)
    answer: 0
    measure: { kind: flag, flag: d }
    explain: '`cld` cleared it right after the add.'

exercises:
  run:
    starter: score.asm
    checks:
      - id: shown
        title: The top left corner shows 24
        kind: text
        at: $0400
        equals: '24'
      - id: score
        title: '$FB holds the score, $24'
        kind: memory
        range: $fb
        equals: $24
      - id: binary
        title: Decimal mode is off at the end
        kind: flag
        flag: d
        set: false
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0402-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: score15.asm
    checks:
      - id: shown
        title: The top left corner shows 34
        kind: text
        at: $0400
        equals: '34'
      - id: score
        title: '$FB holds the score, $34'
        kind: memory
        range: $fb
        equals: $34
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - Change the number of points in `adc`.
      - check: score
        text: >-
          A BCD number is written in hex: 15 points are `#$15`. `#15` is `$0F`, which is not a BCD
          number, and the score goes wrong.

  make:
    starter: score6.asm
    solution: score6-solution.asm
    checks:
      - id: shown
        title: The top left corner shows 010235
        kind: text
        at: $0400
        equals: '010235'
      - id: score
        title: '$FB, $FC and $FD hold 010235, lowest digits first'
        kind: memory
        range: $fb-$fd
        equals: [$35, $02, $01]
      - id: binary
        title: Decimal mode is off at the end
        kind: flag
        flag: d
        set: false
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0406-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Two parts. First the add: like the 16-bit add of lesson 3.3, with three bytes instead of
        two, inside `sed` … `cld`. Then the printing: the six-digit version of the program you ran,
        either written out three times or as a loop over the bytes with `lda $fa,x`.
      - check: score
        text: >-
          250 points as three BCD bytes are `$00 $02 $50`. Add the lowest byte first, `$FB` +
          `$50`, then `$FC` + `$02`, then `$FD` + `$00`, with one `clc` before the first. The last
          add is needed for the carry: `$99` + `$02` + 1 goes past 99.
      - check: shown
        text: >-
          Put a breakpoint on the first instruction of your printing part and press **Assemble &
          run**. If `$FB`–`$FD` in the memory view hold `$35 $02 $01`, the add is right and the
          bug is in the printing. Each byte gives two digits, high nibble first, and the highest
          byte, `$FD`, goes on the left.
      - check: binary
        text: Put `cld` after the last `adc`, before anything else.
      - check: rest
        text: >-
          Six digits fill `$0400`–`$0405`. If a seventh cell changed, count the stores, or the
          passes of your loop.

quiz:
  recall:
    - id: lsr4
      question: A holds `$A8`. After four `lsr`, what is in A?
      answer: $0a
    - id: ora30
      question: 'A holds `$04`. After `ora #$30`, what is in A?'
      answer: $34

review:
  - id: sed
    question: Which instruction turns decimal mode on?
    answer: sed
  - id: cld
    question: Which instruction turns decimal mode off?
    answer: cld
  - id: bcd-add
    question: 'Decimal mode is on and C is clear. A holds `$19`. After `adc #$05`, what is in A?'
    answer: $24
  - id: bcd-carry
    question: 'Decimal mode is on and C is clear. A holds `$99`. After `adc #$01`, is C set or clear?'
    choices: [set, clear]
    answer: set
  - id: bcd-points
    question: How do you write 15 points as a BCD number, in hex?
    answer: $15
    notation: hex
  - id: trust
    question: After `adc` in decimal mode on the C64, which flag tells you the result is right?
    choices: [C, Z, N]
    answer: C
  - id: digit-code
    question: What is the screen code of the digit 7?
    answer: $37
---

## Recall

From lessons 3.5 and 3.4.

## Learn

### One digit per nibble

A score is shown in decimal digits. Turning a binary number into decimal digits takes dividing by
10, again and again (lesson 3.2). Games avoid that: they keep the score as **BCD**, binary-coded
decimal, with one decimal digit, 0 to 9, in each nibble. The byte `$24` means 24; the hex digits A
to F never appear. One byte holds two digits, three bytes hold six.

### Decimal mode

`sed` (**se**t **d**ecimal) sets the D flag. While D is set, `adc` and `sbc` count in decimal:

| A     | + (C clear) | A after | C after |
| ----- | ----------- | ------- | ------- |
| `$19` | `$05`       | `$24`   | 0       |
| `$09` | `$01`       | `$10`   | 0       |
| `$99` | `$01`       | `$00`   | 1       |

The carry works as in lesson 3.3, only at 100 instead of 256: `$99` + `$01` gives `$00` and a
carry into the next two digits. `cld` (**cl**ear **d**ecimal) switches decimal mode off. Only `adc`
and `sbc` change: `inx`, `inc` and the compares still count in binary, so `inx` turns `$19` into
`$1A`. Source: [6502.org, Decimal Mode](http://www.6502.org/tutorials/decimal_mode.html) by Bruce
Clark, sections 3 to 5. The tests of this course check the table, and the rules below, in the
emulator.

Three rules:

- **Write BCD numbers in hex.** 15 points are `#$15`. `#15` is `$0F`, which is not a BCD number,
  and the sum comes out wrong.
- **Trust C, not Z.** The C64's processor, the 6510, works like the original 6502 here: it sets
  Z from the binary sum, not the decimal one. `$99` + `$01` gives A = `$00` with Z clear. C is
  right.
- **Switch it off with `cld` straight after the sum.** The 6502 never clears D by itself, not even
  when an interrupt arrives. If a
  program returns to BASIC with D set, BASIC's own sums go wrong: `PRINT 9+1` then answers
  `?OVERFLOW  ERROR`.

### Printing a BCD byte

Each nibble is a digit. Four `lsr` move the high nibble down into the low one, filling the top
with 0s; `and #$0f` keeps just the low nibble. The digits 0 to 9 are screen codes `$30` to `$39`
(lesson 2.2), so `ora #$30` turns digit 4 into `$34`, the character 4.

### Zero page with X

`lda $fa,x` loads the byte at `$FA` + X, like `lda $0400,x` but with a zero-page address, so the
instruction is a byte shorter (lesson 1.2). With X = 3, 2, 1 it reads `$FD`, `$FC`, `$FB`: three
bytes of a score, highest digits first, in a loop that counts down as in lesson 2.4.

## Predict

Read the program. 19 + 5 = 24.

## Run

Press **Assemble & run**: the top left corner shows 24.

Now press **❚▶ Step** (Assemble & step) and **Step** through the add. `sed` lights D in the
register box. The note on `adc` says it adds in decimal mode, and after it A is `$24`, not `$1E`.
`cld` turns D off again. Step on through the printing and watch A: `$24`, then `$02` after the
four `lsr`, then `$32`.

## Modify

Change one number so that the program adds 15 points instead of 5, and the corner shows 34.

## Make

The module project: a 6-digit score. The score is three BCD bytes, `$FB` (the lowest two digits),
`$FC` and `$FD` (the highest two), and starts at 009985. Add 250 points and show all six digits in
row 0, columns 0 to 5. The result is 010235: the carry has to travel through all three bytes.

No subroutines yet (they come in module 4): write the printing for each byte out in full, or use a
loop with `lda $fa,x`.
