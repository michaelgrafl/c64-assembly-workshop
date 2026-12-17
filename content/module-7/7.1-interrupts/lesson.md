---
title: Interrupts

predictions:
  - id: ticks
    question: >-
      The run lasts 50 frames, one second. What is in `ticks` (`$C000`) at the end?
    answer: 60
    measure: { kind: memory, address: $c000 }
    explain: >-
      The interrupt comes 60 times a second, whatever the picture does, and the handler adds 1 to
      `ticks` each time. The program itself returned to BASIC long before.
  - id: vector-low
    question: What is in `$0314` at the end? Answer in hex.
    answer: $22
    measure: { kind: memory, address: $0314 }
    explain: >-
      The low byte of `tick`'s address. The summary under the editor says where the program ends;
      `tick` is the label at `$0822`, so `#<tick` is `$22`.
  - id: vector-high
    question: And in `$0315`? Answer in hex.
    answer: $08
    measure: { kind: memory, address: $0315 }
    explain: The high byte of `$0822`, from `#>tick`.

exercises:
  run:
    starter: tick.asm
    stop: frames
    frames: 50
    checks:
      - id: hooked
        title: The vector at $0314 holds the handler's address, $0822
        kind: memory
        range: $0314-$0315
        equals: [$22, $08]
      - id: ticks
        title: The handler ran about 60 times in a second
        kind: count
        range: $c000
        values: 59-61
        min: 1

  modify:
    solution: second.asm
    stop: frames
    frames: 110
    checks:
      - id: steady
        title: The border keeps its colour between the seconds
        kind: change
        address: $d020
        amount: 0
        every: 55-95
      - id: first
        title: After one second the border is light grey, the next colour
        kind: memory
        range: $d020
        equals: 15
        after: 60
      - id: second
        title: After two seconds it is black
        kind: memory
        range: $d020
        equals: 0
        after: 110
    hints:
      - >-
        Count in the handler: only every 60th interrupt changes the border. `ticks` is the
        counter; when it reaches 60, set it back to 0 and do the `inc $d020`.
      - check: steady
        text: >-
          After `inc ticks`: `lda ticks`, `cmp #60`, and `bne` past the `inc $d020` to the
          `jmp $ea31`. Give the `jmp` a label to branch to.
      - check: second
        text: >-
          Set `ticks` back to 0 when it has reached 60, or it will take 256 interrupts to come
          round to 60 again.

  make:
    starter: countdown.asm
    solution: countdown-solution.asm
    stop: frames
    frames: 215
    checks:
      - id: three
        title: The countdown starts at 3, in the top right corner
        kind: memory
        range: $0427
        equals: $33
        after: 40
      - id: white
        title: The digit is white
        kind: memory
        range: $d827
        equals: 1
        after: 40
      - id: two
        title: After one second it shows 2
        kind: memory
        range: $0427
        equals: $32
        after: 60
      - id: one
        title: After two seconds, 1
        kind: memory
        range: $0427
        equals: $31
        after: 110
      - id: zero
        title: After three seconds, 0
        kind: memory
        range: $0427
        equals: $30
        after: 160
      - id: red
        title: At 0 the border is red
        kind: memory
        range: $d020
        equals: 2
        after: 160
      - id: blue
        title: Before that the border keeps its colour
        kind: memory
        range: $d020
        equals: 14
        after: 140
      - id: stops
        title: The countdown stays at 0
        kind: memory
        range: $0427
        equals: $30
        after: 215
    hints:
      - >-
        Two parts. The start points the vector at `tick`, as in Run. The handler counts 60
        interrupts as in Modify, but takes 1 from `left` in place of changing the border, and
        then always shows `left` as a digit.
      - check: three
        text: >-
          A digit's screen code is `$30` plus the number: `lda left`, `clc`, `adc #$30`,
          `sta $0427`. Do it at every interrupt, also when nothing changed, so the digit is
          there from the start.
      - check: white
        text: >-
          The cell's colour is at `$D827`, `$D400` above `$0427`: store 1 there.
      - check: two
        text: >-
          `dec left` once `ticks` has reached 60, and set `ticks` back to 0. If the digit never
          changes, check the start: `sei`, the two stores to `$0314` and `$0315`, `cli`.
      - check: red
        text: >-
          `dec left` sets Z when `left` becomes 0: `bne` past `lda #2`, `sta $d020`.
      - check: stops
        text: >-
          At the top of the handler: `lda left`, and `beq` to the part that shows the digit, so
          that at 0 nothing is counted any more.

quiz:
  recall:
    - id: sei
      question: Which instruction keeps the KERNAL's interrupt from running?
      answer: sei
    - id: low-byte
      question: 'What does `lda #<$0428` load into A? Answer in hex.'
      answer: $28
      notation: hex
    - id: jsr-stack
      question: How many bytes does `jsr` push on the stack?
      answer: 2

review:
  - id: vector
    question: At which address is the low byte of the interrupt vector that the KERNAL jumps through?
    answer: $0314
  - id: kernal-handler
    question: At which address is the KERNAL's own interrupt handler? Answer in hex.
    answer: $ea31
    notation: hex
  - id: cli
    question: Which instruction lets interrupts through again after `sei`?
    answer: cli
  - id: rate
    question: About how many times a second does the KERNAL's interrupt come?
    answer: 60
  - id: pushed
    question: How many bytes does the CPU push on the stack when it takes an interrupt?
    answer: 3
  - id: flag
    question: Which flag does `sei` set?
    choices: [I, C, Z, N]
    answer: I
  - id: why-sei
    question: Why `sei` before changing `$0314` and `$0315`?
    choices:
      - An interrupt between the two stores would jump to a half-changed address
      - The vector is read-only while interrupts are on
      - It makes the stores faster
    answer: An interrupt between the two stores would jump to a half-changed address

introduces:
  instructions: [cli]
  addresses: [$0314]
---

## Recall

From lessons 5.1, 4.4 and 4.2.

## Learn

### What an interrupt is

So far the CPU has done one thing: the next instruction of your program. An **interrupt** is a
signal from a chip that makes the CPU stop after the instruction it is in, run a piece of code
called the **handler**, and then go on where it was, as if nothing had happened. The program that
was interrupted does not call the handler and does not notice it.

When the CPU takes an interrupt it pushes three bytes on the stack: the address to come back to,
2 bytes as `jsr` does, and the flags. Then it sets the I flag and jumps to the address stored at
`$FFFE` and `$FFFF`. On the C64 that is `$FF48`, in the KERNAL ROM.

### The KERNAL's interrupt

A timer chip, CIA 1, sends an interrupt about 60 times a second. You met it in lesson 5.1: its
handler scans the keyboard for BASIC and blinks the cursor, and `sei` kept it out of the frame
loop.

The code at `$FF48` pushes A, X and Y, so that the handler can use them, and then does this:

```
jmp ($0314)
```

That is `jmp` to the address that is stored in `$0314` (low byte) and `$0315` (high byte). Those
two bytes are in RAM, and they hold `$EA31`: the KERNAL's own handler. At its end the handler
pulls Y, X and A back and returns to the interrupted program.

`$0314` is the **interrupt vector**. Because it is in RAM, a program can store another address
there, and from then on its own code runs 60 times a second.

### Hooking the vector

```
sei
lda #<tick
sta $0314
lda #>tick
sta $0315
cli
```

`#<tick` is the low byte of the address of the label `tick`, and `#>tick` its high byte.

`sei` sets the I flag: while it is set, the CPU does not take interrupts. `cli` clears it again.
They are needed here because the two stores are two instructions. An interrupt between them would
jump to an address that is half old and half new.

The handler does its own work and then jumps to `$EA31`, so the keyboard and the cursor go on
working:

```
tick:   inc ticks
        jmp $ea31
```

A handler may use A, X and Y freely: the KERNAL saved them. It must be short, because everything
else waits while it runs.

### The handler outlives the program

The program ends with `rts` and BASIC says READY., but the vector still points to `tick`, so the
handler keeps running until the C64 is reset. An interrupt needs no loop that calls it.

## Predict

Read the program. It returns to BASIC at once; the handler `tick` stays.

## Run

Press **Assemble & run**: READY. appears, and the border flickers through all 16 colours, 60
changes a second. You can type on the C64 meanwhile: click its screen and type `PRINT 1+1` and
RETURN. BASIC works, and the border goes on.

Put a breakpoint on `inc ticks` (line 17) and press **Assemble & run**. The C64 stops in the
handler. Look at the flag boxes: **I** is lit, the CPU set it when it took the interrupt. Open the
**Stack** tab: on top are Y, X and A, which the KERNAL pushed, and under them the three bytes the
CPU pushed.

Press ▶ a few times. Each press runs to the next interrupt, a sixtieth of a second later. Type
`$C000` into the address field above the memory view: `ticks` is one more each time. Remove the
breakpoint and press ▶.

Press **↺ Reset**: the vector holds `$EA31` again and the border is still.

## Modify

Change the handler so that the border changes once a second, not 60 times: only every 60th
interrupt does the `inc $d020`. Use `ticks` to count from 0 to 59.

## Make

A countdown in the top right corner of the screen (`$0427`, in white): it shows 3, and one second
later 2, then 1, then 0. At 0 the border turns red (2) and the countdown stops. The interrupt
does all of it; the program itself only sets things up and returns to BASIC.

The starter has `ticks` and `left` and sets them to 0 and 3.
