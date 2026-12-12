I'm learning Commodore 64 6502 assembly with a self-paced course, and I'm stuck. Please act as a tutor: give me hints and ask me questions that lead me to the problem, one step at a time. Don't write the corrected code for me.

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
        bne colour
        rts
```

## Result

- Assembled OK: 23 bytes at $0810
- Checks: 4 of 6 pass; in the check run the program returned to BASIC after 1 091 cycles.
- PASS: Top row is filled with ●
- FAIL: Top row is white (requires $D800–$D827 == $01 (white)): 39 of 40 cells correct; $D800 (row 0, column 0) is $0E (light blue), expected $01 (white)
- FAIL: Nothing else changed colour (requires $D828–$DBE7 unchanged since start): $D828 (row 1, column 0) changed from $0E (light blue) to $01 (white)
- PASS: The colour loop counts down with dex
- PASS: Returns to BASIC within 1 frame

## Machine state (I paused it at $0824, colour.asm line 15)

```
A=$01 X=$00 Y=$00 SP=$F6 PC=$0824 (colour.asm line 15: bne colour)
Flags: N=0 V=0 D=0 I=0 Z=1 C=1

; Top row is white: $D800-$D827, expected all $01
; (only the low 4 bits count here, so only those are shown)
$D800: 0E 01 01 01 01 01 01 01 01 01 01 01 01 01 01 01   ; row 0, column 0
$D810: 01 01 01 01 01 01 01 01 01 01 01 01 01 01 01 01   ; row 0, column 16
$D820: 01 01 01 01 01 01 01 01                           ; row 0, column 32

; Nothing else changed colour: $D828-$DBE7, should be unchanged
; (only the low 4 bits count here, so only those are shown)
$D828: 01 0E 0E 0E 0E 0E 0E 0E 0E 0E 0E 0E 0E 0E 0E 0E   ; row 1, column 0
```

## The last 16 instructions executed (oldest first, of 156)

```
$0824  bne colour   A=$01 X=$04 Y=$00 flags=C            ; colour.asm line 15
$081E  lda #$01     A=$01 X=$04 Y=$00 flags=C            ; colour.asm line 12
$0820  sta $D800,x  A=$01 X=$04 Y=$00 flags=C            ; colour.asm line 13
$0823  dex          A=$01 X=$03 Y=$00 flags=C            ; colour.asm line 14
$0824  bne colour   A=$01 X=$03 Y=$00 flags=C            ; colour.asm line 15
$081E  lda #$01     A=$01 X=$03 Y=$00 flags=C            ; colour.asm line 12
$0820  sta $D800,x  A=$01 X=$03 Y=$00 flags=C            ; colour.asm line 13
$0823  dex          A=$01 X=$02 Y=$00 flags=C            ; colour.asm line 14
$0824  bne colour   A=$01 X=$02 Y=$00 flags=C            ; colour.asm line 15
$081E  lda #$01     A=$01 X=$02 Y=$00 flags=C            ; colour.asm line 12
$0820  sta $D800,x  A=$01 X=$02 Y=$00 flags=C            ; colour.asm line 13
$0823  dex          A=$01 X=$01 Y=$00 flags=C            ; colour.asm line 14
$0824  bne colour   A=$01 X=$01 Y=$00 flags=C            ; colour.asm line 15
$081E  lda #$01     A=$01 X=$01 Y=$00 flags=C            ; colour.asm line 12
$0820  sta $D800,x  A=$01 X=$01 Y=$00 flags=C            ; colour.asm line 13
$0823  dex          A=$01 X=$00 Y=$00 flags=Z,C          ; colour.asm line 14
```

## My question

<type your question here>
