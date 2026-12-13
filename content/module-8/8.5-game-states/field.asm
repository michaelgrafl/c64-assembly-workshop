; field.asm: the playfield of lesson 4.5 as a subroutine, to .include
; together with plot.asm. This file is read-only.

; field: clear the screen and draw a frame of light grey solid blocks
; around its edge: rows 0 and 24, and columns 0 and 39.
; changes: A, X, Y, the flags, $02 (left at 15, light grey)
field:  jsr clear       ; an empty screen
        lda #15         ; light grey
        sta $02
        lda #$a0        ; a solid block
        ldx #0          ; the top and bottom rows: X from 0 to 39
ftop:   ldy #0
        jsr plot        ; row 0, column X
        ldy #24
        jsr plot        ; row 24, column X
        inx
        cpx #40
        bne ftop
        ldy #1          ; the sides: Y from 1 to 23
fside:  ldx #0
        jsr plot        ; row Y, column 0
        ldx #39
        jsr plot        ; row Y, column 39
        iny
        cpy #24
        bne fside
        rts
