---
title: Text from a table

predictions:
  - id: lda-count
    question: How many times does line 6, `lda msg,y`, run?
    answer: 5
    measure: { kind: executions, line: 6 }
  - id: a-end
    question: What does A hold when the program returns?
    answer: $0F
    measure: { kind: register, register: a }
    explain: >-
      The last character loaded is the O of HELLO, screen code `$0F` (O is the 15th letter).
      `iny` and `cpy` do not touch A.
  - id: data
    question: >-
      The message is stored in the program, right after `rts`. What is the first byte of the
      message, the byte at the address `msg`?
    answer: $08
    measure: { kind: memory, address: $081e }
    explain: >-
      `.text "hello"` stores the screen codes of H, E, L, L, O, because `.enc "screen"` is in
      force: `$08` first. In the editor, the bytes next to the last line start with it:
      `08 05 0C …`, H, E, L and the rest of the message.

exercises:
  run:
    starter: hello.asm
    checks:
      - id: hello
        title: Row 0 says HELLO
        kind: text
        at: $0400
        equals: hello
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0405-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: hello-world.asm
    checks:
      - id: hello
        title: Row 0 says HELLO, WORLD
        kind: text
        at: $0400
        equals: hello, world
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $040c-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Two things decide what appears: the text after `.text`, and the number in `cpy`.
      - check: hello
        text: >-
          If the start is right but the end is cut off, the loop stops too early: `cpy` needs the
          number of characters in the message. Count the comma and the space too.
      - check: rest
        text: >-
          The loop copied more bytes than the message has, and the bytes after the message are
          not text. Count the characters again, comma and space included.
      - diagnostic: uppercase-text
        text: Write the message in lower case; the C64 shows it in capitals.

  make:
    starter: marker.asm
    solution: marker-solution.asm
    checks:
      - id: message
        title: Row 1 says NO COUNTING NEEDED
        kind: text
        at: $0428
        equals: no counting needed
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except: $0428-$0439
      - id: no-cpy
        title: The loop stops at the 0 byte, without cpy
        kind: avoids
        instruction: cpy
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Start from the loop you ran, with `$0428` as the screen address. Instead of `cpy` and
        `bne` at the end, check right after `lda` whether the byte just loaded is the 0 byte.
      - check: no-cpy
        text: >-
          `lda` sets Z when it loads 0 (lesson 2.1). So `beq` right after `lda msg,y` can leave the
          loop when it reaches the marker.
      - check: returns
        text: >-
          The loop needs a way out and a way back. The way out is `beq` to a label on `rts`. The
          way back: after `iny`, Y is never 0 in this program, so `bne loop` always jumps.
      - check: rest
        text: >-
          Something was stored outside the message's cells. If the cell after the message
          changed, the 0 byte was stored too: test for it before `sta`, not after.
      - diagnostic: undefined-symbol
        text: >-
          Every label you branch to must be defined, e.g. `done:` in front of `rts`, and spelt
          the same in both places.

quiz:
  recall:
    - id: indexed
      question: X holds 5. Which address does `sta $0428,x` store to?
      answer: $042d
      explain: '`$0428` + 5 = `$042D`: row 1, column 5.'
    - id: lda-zero
      question: '`lda` loads the byte 0. Which flag does that set?'
      choices: [N, Z, C]
      answer: Z

review:
  - id: lda-indexed
    question: '`msg` is at `$0820` and Y holds 2. Which address does `lda msg,y` read?'
    answer: $0822
  - id: text-enc
    question: Which line makes `.text "hi"` produce screen codes?
    answer: ['.enc "screen"', ".enc 'screen'"]
  - id: data-after-rts
    question: Why does the message go after `rts`?
    choices: [so the CPU never runs it as instructions, because .text must be last, so it is faster]
    answer: so the CPU never runs it as instructions
  - id: end-marker
    question: Which instruction leaves a loop when `lda` has just loaded a 0 byte?
    answer: beq
  - id: iny
    question: Which instruction adds 1 to Y?
    answer: iny
---

## Recall

From lessons 2.1 and 2.3.

## Learn

### Data in the program

`.text "hello"` puts bytes into the program: the codes of the characters, here screen codes
because of `.enc "screen"`. A label in front, `msg:`, names the address of the first byte.

Data goes after `rts`, where the CPU never gets to it. If the CPU ran into it, it would treat the
bytes as instructions, with unpredictable results.

### Reading with an index

`lda msg,y` loads the byte at `msg` + Y. It is the reading side of `sta $0400,x` from lesson 2.3,
and it works with X or Y. Y can index stores as well: `sta $0400,y`. A loop that runs Y from 0
upwards copies the message byte by byte, the same Y picking the character and the screen cell.

### Ending on a marker

Counting characters is easy to get wrong, and the count must change whenever the text does. The
alternative: end the data with a **0 byte** (`.byte 0`) and stop when `lda` loads it. `lda` sets Z
for 0, so `beq` right after it can leave the loop. The catch: screen code 0 is `@`, so a message
ending this way cannot contain `@`.

The loop still needs a way back to its start, and without `cpy` there is nothing to compare. But
`iny` sets Z only when Y wraps round from `$FF` to 0, which never happens in a message shorter than
256 bytes, so `bne loop` right after `iny` always jumps back:

```
loop:   lda msg,y   ; Z is set by the 0 byte
        beq done    ; the marker: leave
        ...         ; use the character
        iny
        bne loop    ; always jumps back
done:   rts
```

## Predict

Read the program. The message is the last line; `msg` is its address, `$081E`.

## Run

Put a breakpoint on `lda msg,y` (line 6) and press **Assemble & run**. Step through one pass, five
instructions, until you are back at `lda msg,y`, and watch Y and A: A gets a character, `sta`
puts it on the screen, and Y moves on. Press ▶ to finish. (A breakpoint on `rts` shows A as the
program leaves it.)

## Modify

Change the message to `hello, world` and make the loop copy all of it.

## Make

Copy the message in this program to row 1, stopping at the 0 byte that ends it. Don't count the
characters: the program must not use `cpy`.
