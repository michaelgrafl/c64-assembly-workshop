---
title: The raster interrupt

predictions:
  - id: runs
    question: >-
      The run lasts 20 frames. How often does the handler run, counted at its first instruction
      (`split`)?
    answer: 40
    measure: { kind: executions, label: split }
    explain: 'Twice per frame: at line 100 and at line 180.'
  - id: kernal
    question: And how often does it go on to the KERNAL's handler, counted at `lower`?
    answer: 20
    measure: { kind: executions, label: lower }
    explain: >-
      Once per frame, at line 180 only. So the KERNAL scans the keyboard 50 times a second now,
      not 60, and BASIC still works.

exercises:
  run:
    starter: split.asm
    stop: frames
    frames: 20
    checks:
      - id: above
        title: Above line 100 the border is light blue
        kind: picture
        line: 60
        equals: 14
      - id: above-screen
        title: The screen at line 60 is blue
        kind: picture
        line: 60
        where: screen
        equals: 6
      - id: band
        title: From line 103 to line 178 the border is red
        kind: picture
        line: 103
        equals: 2
      - id: band-end
        title: The border at line 178 is red
        kind: picture
        line: 178
        equals: 2
      - id: band-screen
        title: The screen at line 140 is red
        kind: picture
        line: 140
        where: screen
        equals: 2
      - id: below
        title: From line 183 on the border is light blue again
        kind: picture
        line: 183
        equals: 14
      - id: below-screen
        title: The screen at line 200 is blue
        kind: picture
        line: 200
        where: screen
        equals: 6

  modify:
    solution: band.asm
    stop: frames
    frames: 20
    checks:
      - id: old
        title: Line 110 is light blue now
        kind: picture
        line: 110
        equals: 14
      - id: before
        title: The border at line 128 is still light blue
        kind: picture
        line: 128
        equals: 14
      - id: green
        title: From line 133 to line 168 the border is green
        kind: picture
        line: 133
        equals: 5
      - id: green-end
        title: The border at line 168 is green
        kind: picture
        line: 168
        equals: 5
      - id: green-screen
        title: The screen at line 150 is green
        kind: picture
        line: 150
        where: screen
        equals: 5
      - id: after
        title: From line 173 on the border is light blue again
        kind: picture
        line: 173
        equals: 14
      - id: after-screen
        title: The screen at line 180 is blue
        kind: picture
        line: 180
        where: screen
        equals: 6
    hints:
      - >-
        Four numbers change: the first line (in the setup), the two lines the handler asks for
        next, and the colour. `cmp #140` can stay: 130 is below 140, and 170 is above it.
      - check: green
        text: >-
          The setup stores the first line in `$D012`: 130. In the handler, the upper part stores
          5 (green) in `$D020` and `$D021` and asks for line 170.
      - check: after
        text: >-
          The light blue comes back at the second interrupt. The upper part of the handler must
          ask for line 170 as the next interrupt, not 180.
      - check: old
        text: >-
          The lower part must ask for line 130 as the next interrupt, not 100.

  make:
    starter: stripes.asm
    solution: stripes-solution.asm
    stop: frames
    frames: 20
    checks:
      - id: red
        title: The border at line 60 is red
        kind: picture
        line: 60
        equals: 2
      - id: red-screen
        title: The screen at line 110 is red
        kind: picture
        line: 110
        where: screen
        equals: 2
      - id: white
        title: The border at line 125 is white
        kind: picture
        line: 125
        equals: 1
      - id: white-screen
        title: The screen at line 175 is white
        kind: picture
        line: 175
        where: screen
        equals: 1
      - id: green
        title: The border at line 190 is green
        kind: picture
        line: 190
        equals: 5
      - id: green-screen
        title: The screen at line 245 is green
        kind: picture
        line: 245
        where: screen
        equals: 5
      - id: green-on
        title: The border stays green below the screen and above it, to line 49
        kind: picture
        line: 270
        equals: 5
      - id: green-top
        title: The border at line 40 is green
        kind: picture
        line: 40
        equals: 5
    hints:
      - >-
        One handler for all three interrupts. `zone` says which stripe this interrupt starts:
        take its colour from `cols`, then add 1 to `zone` and take the next line from `lines`.
      - check: red
        text: >-
          First `lda #%00000001`, `sta $d019`. Then `ldx zone`, `lda cols,x`, and store A in
          `$D020` and `$D021`.
      - check: white
        text: >-
          After the colour: `inx`, and when X is 3 make it 0 (`cpx #3`, `bne`, `ldx #0`). Then
          `stx zone`, `lda lines,x`, `sta $d012`.
      - check: green-on
        text: >-
          Nothing changes the colour after line 184 until line 51 comes again in the next frame,
          so green stays. If the border is another colour there, look for a fourth store.

quiz:
  recall:
    - id: raster
      question: Which address shows the raster line the beam is on?
      answer: $d012
    - id: lines
      question: How many raster lines does one PAL frame have?
      answer: 312
    - id: vector
      question: At which address is the low byte of the interrupt vector?
      answer: $0314

review:
  - id: enable
    question: Which address says which events the VIC-II may interrupt for?
    answer: $d01a
  - id: ack
    question: Which address does a raster interrupt's handler write 1 to, to tell the VIC-II "seen"?
    answer: $d019
  - id: line
    question: Writing to which address sets the raster line of the interrupt (its low 8 bits)?
    answer: $d012
  - id: bit8
    question: Which bit of `$D011` is bit 8 of the interrupt's raster line?
    answer: 7
  - id: cia-off
    question: Which address gets `%01111111` to switch off CIA 1's timer interrupt?
    answer: $dc0d
  - id: exit
    question: >-
      To which address does a handler jump to pull Y, X and A and return, without the KERNAL's
      keyboard scan? Answer in hex.
    answer: $ea81
    notation: hex
  - id: no-ack
    question: What happens when the handler does not write to `$D019`?
    choices:
      - The interrupt comes again as soon as the handler returns
      - The interrupt never comes again
      - The C64 resets
    answer: The interrupt comes again as soon as the handler returns

introduces:
  addresses: [$d019]
---

## Recall

From lessons 5.1 and 7.1.

## Learn

### An interrupt at a raster line

In lesson 5.1 the program waited for the beam: it read `$D012` round and round until line 250
came. The video chip can do the waiting. Tell it a raster line, and it sends an interrupt each
time the beam starts that line. Until then the CPU is free for other work.

This **raster interrupt** comes through the same vector as the timer's, `$0314`. Three registers
of the VIC-II set it up ("Mapping the Commodore 64", locations 53265, 53266, 53273 and 53274):

| Address | Writing it                                                         |
| ------- | ------------------------------------------------------------------ |
| `$D012` | the raster line to interrupt at, its low 8 bits                    |
| `$D011` | bit 7: bit 8 of that line (for lines 256 to 311)                   |
| `$D01A` | bit 0 set: the VIC-II may interrupt at that line                   |
| `$D019` | bit 0 set: "seen". The VIC-II then stops asking for the interrupt. |

`$D012` has two jobs: reading it gives the line the beam is on, writing it sets the line of the
interrupt. The other bits of `$D011` do other things, so the program changes only bit 7:

```
lda $d011
and #%01111111
sta $d011
```

### Seen

The VIC-II keeps asking for its interrupt until the handler writes a 1 to bit 0 of `$D019`. A
handler that forgets this is called again the moment it returns, and again, and the program
underneath gets no time at all.

The VIC-II notes in `$D019` that the beam reached its line even while it may not interrupt. So
when the setup allows the interrupt, an old note is usually waiting, and the first interrupt
would come at once, wherever the beam is. The setup writes the 1 to `$D019` as well, to forget it:

```
lda #%00000001
sta $d01a
sta $d019
```

### The timer must be quiet

CIA 1 still sends its interrupt 60 times a second, through the same vector, at any raster line.
A handler that changes colours would then run in the wrong places. So the setup switches the
timer's interrupt off, and reads the same register once to clear a request that is waiting:

```
lda #%01111111
sta $dc0d
lda $dc0d
```

### Two ways out

With the timer off, nobody calls the KERNAL's handler, so the keyboard is dead unless your
handler goes on to `$EA31` itself. Once per frame is enough. The other interrupts of the frame
end with the last instructions of the KERNAL's handler, at `$EA81`:

```
pla       ; at $EA81
tay
pla
tax
pla
rti
```

They pull Y, X and A, which the code at `$FF48` pushed. `rti` then pulls the flags and the
address that the CPU pushed, and the interrupted program goes on.

### Changing a colour halfway down

The beam draws the picture from the top. A colour stored in `$D020` or `$D021` counts from where
the beam is at that moment. So a handler that runs at line 100 and stores red, and runs again at
line 180 and stores blue, makes a red band across the picture, in every frame, 50 times a second:
a **raster split**. One screen can have more colours, or two kinds of picture, this way.

The handler starts a little after the line begins, because the CPU first finishes its
instruction and the KERNAL pushes the registers. So the colour changes somewhere along line 100
or 101, not at the left edge of line 100. From line 103 on, the whole line is red.

## Predict

Read the program. Its handler tells the two interrupts of a frame apart by reading `$D012`.

## Run

Press **Assemble & run**: a red band goes across the picture, border and screen, and READY. is
there. Click the C64 screen and type something: BASIC works, because the handler goes on to
`$EA31` once per frame.

Open the **Raster** tab under the C64 screen. The list names the two interrupts of the frame, on
lines 100 and 180, and the stores to `$D020` and `$D021` each one made.

Put a breakpoint on `lda $d012` (line 26) and press **Assemble & run**. The C64 stops in the
handler; press **Step** once and A holds the line, `$64` (100) or `$B4` (180), or one more. Press
▶: the next stop is the other interrupt of the frame. Remove the breakpoint and press ▶.

Now turn the first two instructions of the handler into comments: type a `;` between `split:` and
`lda #%00000001` (the label must stay), and another before `sta $d019`. Press **Assemble & run**.
The red starts at the top of the picture now, and nothing you type
on the C64 appears: the handler runs without end, at every line, and BASIC gets no time. Take the
two semicolons out again.

## Modify

Make the band narrower and green: from line 130 to line 170, in green (5). The lines above and
below stay as they are.

## Make

Three stripes, border and screen alike: red (2) from line 51, the first line of the screen, white
(1) from line 118, and green (5) from line 184. Green then stays, down through the bottom border
and the top border, until line 51 comes again.

The starter sets everything up and has two tables, `lines` and `cols`. Write the handler: one
handler for all three interrupts, with `zone` to remember which stripe comes next.
