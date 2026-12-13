---
title: 'Colour RAM: your name in colour'
introduces:
  addresses: [$d800]

predictions:
  - id: h-colour
    question: What byte is at `$D800` when the program returns?
    answer: $F7
    measure: { kind: memory, address: $d800 }
    explain: >-
      The 7 is yellow, the colour the program stored. The F is the upper four bits, which colour
      RAM does not store: they read as 1s here, as in `$D020` (lesson 0.3).
  - id: i-colour
    question: What byte is at `$D801`, the colour of the I?
    answer: $FE
    measure: { kind: memory, address: $d801 }
    explain: >-
      Nothing stored a colour there, so the I keeps the colour every cell had already: light
      blue, 14, which is `$E`. Storing a character never changes its colour.

exercises:
  run:
    starter: colour.asm
    checks:
      - id: hi
        title: The top left corner says HI
        kind: text
        at: $0400
        equals: hi
      - id: yellow
        title: The H is yellow
        kind: memory
        range: $d800
        equals: $07
      - id: colours
        title: No other cell changed colour
        kind: unchanged
        range: $d801-$dbe7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: colour-i.asm
    checks:
      - id: yellow
        title: The I is yellow
        kind: memory
        range: $d801
        equals: $07
      - id: colours
        title: No other cell changed colour
        kind: unchanged
        range: $d800-$dbe7
        except: $d801
      - id: hi
        title: The top left corner says HI
        kind: text
        at: $0400
        equals: hi
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - The colour of the cell at `$0400` + n is at `$D800` + n.
      - check: yellow
        text: >-
          The I is at `$0401`, one cell after the H, so its colour is at `$D801`, one after
          `$D800`.

  make:
    starter: name.asm
    solution: name-solution.asm
    checks:
      - id: start
        title: Row 12 has a letter in column 15
        kind: count
        range: $05ef
        values: $01-$1a
        min: 1
      - id: name
        title: Row 12 holds at least two letters from column 15 on
        kind: count
        range: $05ef-$0607
        values: $01-$1a
        min: 2
      - id: yellow
        title: Every character in row 12 is yellow
        kind: ink
        range: $05e0-$0607
        equals: $07
      - id: screen
        title: Nothing outside row 12 changed on screen
        kind: unchanged
        range: $0400-$07e7
        except: $05e0-$0607
      - id: colours
        title: No cell outside row 12 changed colour
        kind: unchanged
        range: $d800-$dbe7
        except: $d9e0-$da07
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Do it in two parts, as in the program you ran: first one `lda`/`sta` pair per letter
        into screen memory, then the colour into colour RAM, one `sta` per letter.
      - check: start
        text: >-
          Row 12, column 15 is `$0400` + 12 × 40 + 15 = `$0400` + 495. 495 is `$01EF`, so the
          first letter goes to `$05EF` and the next ones follow.
      - check: name
        text: >-
          The check counts letters (screen codes `$01`–`$1A`) in row 12 from column 15 on. Write
          letters in lower case after `.enc "screen"`, e.g. `lda #'m'`.
      - check: yellow
        text: >-
          Each letter's colour is `$D400` above its screen address: the letter at `$05EF` gets its
          colour from `$D9EF`. Yellow is 7. You only need to load A once and store it several
          times.
      - check: colours
        text: >-
          A colour landed outside row 12; the check's message says where. Compare it with the
          screen address of the letter it was meant for, plus `$D400`.
      - diagnostic: uppercase-text
        text: >-
          Write the letters in lower case: the C64 shows them as capitals; a capital in the source
          gives a graphics character.
      - diagnostic: unencodable-character
        text: >-
          The C64's screen codes have no accented letters. Write the plain letter instead, e.g.
          `'a'` for `ä`.

quiz:
  recall:
    - id: row-1
      question: At which address does row 1 of the screen start?
      answer: $0428
    - id: code-a
      question: What is the screen code of the letter A?
      answer: 1

review:
  - id: colour-ram
    question: At which address does colour RAM start?
    answer: $d800
  - id: colour-of
    question: Which colour RAM address holds the colour of the character at `$0401`?
    answer: $d801
  - id: boot-colour
    question: What colour does every character have after the C64 starts?
    choices: [white, light blue, blue, black]
    answer: light blue
  - id: yellow
    question: Which colour number is yellow?
    answer: 7
  - id: bits
    question: How many bits of a colour RAM cell hold the colour?
    answer: 4
---

## Recall

From lesson 1.3.

## Learn

### A colour for every cell

Screen memory says which character is in each cell. Its colour comes from **colour RAM**,
`$D800`–`$DBE7`, laid out exactly like screen memory: the colour of the character at
`$0400` + n is at `$D800` + n. The same 16 colour numbers as for the border apply, and the
character is drawn in that colour on the background colour of `$D021`.
([C64-Wiki, Color RAM](https://www.c64-wiki.com/wiki/Color_RAM).)

The two are separate: storing a character leaves its colour alone, and storing a colour leaves
the character alone. After the C64 starts, every cell is light blue (14), the colour BASIC
writes with.

(That holds for this C64, which has the last KERNAL revision, 901227-03: when it clears the screen,
it fills colour RAM with the text colour. Revision 2 filled it with the background colour instead,
so on those machines a character stored in screen memory stayed invisible until its colour was
set. [C64-Wiki (German), KERNAL, "Unterschiedliche Revisionen"](https://www.c64-wiki.de/wiki/KERNAL).)

### Only four bits again

Colour RAM is a chip of its own and stores only four bits per cell, the colour number. The upper
four bits of a byte read from it are not stored anywhere, so don't rely on them: on a real C64
they are whatever was left on the wires, and this emulator shows them as 1s. Yellow, 7, reads
back as `$F7`. As with `$D020`, the checks only look at the colour number.

### From screen address to colour address

The distance between the two is always `$D800` − `$0400` = `$D400`. Row 12, column 15 is
`$0400` + 12 × 40 + 15 = `$05EF`, so its colour is at `$05EF` + `$D400` = `$D9EF`.

## Predict

The program writes HI and stores one colour.

## Run

Press **Assemble & run**, then find `$D800` in the memory view.

## Modify

Change one number so that the I is yellow, and the H keeps its usual colour.

## Make

The module project: write your name in row 12, starting at column 15, with every letter in
yellow. (Accented letters are not in the C64's character set; write the plain letter.)
