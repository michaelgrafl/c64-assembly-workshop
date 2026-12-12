I'm learning Commodore 64 6502 assembly with a self-paced course, and I'm stuck. Please tell me what is wrong and show me the corrected code, with a short explanation of why it works.

My setup: the course assembles my code with its own assembler, which accepts a subset of 64tass syntax, and runs it on an emulated PAL C64: a BASIC line `10 SYS 2064` is put in front of it at $0801, and it is started with RUN, so `rts` returns to BASIC. The course checks the result automatically by running the program and comparing memory and registers when it ends.

## Lesson 2.4: Counting down (Make step)

This program fills the top row with balls and then tries to colour it white, counting down. Two
cells come out wrong. Run it, find out which, and fix it. Colour RAM starts at `$D800`, and white
is colour `$01`.

You will see only one of the two on the screen: the other is in a cell that holds a space, and a
space looks the same in every colour. To find both, put a breakpoint on `rts`, press **Assemble &
run**, and look at `$D800` in the memory view: the bytes the program stored to are highlighted.
The check messages also name the cells that are wrong. To look at one pass of the colour loop, put
a breakpoint on `sta $d800,x` and type the X you want into **Stop at breakpoints only when**:
`x = 40` for the first pass, `x = 1` for the last. The note says which address it stores to.

## My code

`colour.asm`:

```asm
; 2.4 Now colour the row white, counting DOWN
        * = $0810

start:  ldx #$00
loop:   lda #$51
        sta $0400,x
        inx
        cpx #40
        bne loop

        ldx #40         ; start at the far end
colour: lda #$01        ; white
        sta $d800,x     ; colour RAM
        dex             ; Z set at 0
        bne colr
        rts
```

## Result

- The assembler reports 1 error:
  - colour.asm line 15 (`bne colr`): error: `colr` is not defined. Define it as a label (`name:` at the start of a line) or a constant (`name = value`).
- The checks could not run: colour.asm line 15: `colr` is not defined.

## My question

<type your question here>
