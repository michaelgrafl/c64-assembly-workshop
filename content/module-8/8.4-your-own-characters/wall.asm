; wall.asm: the wall routine of lesson 8.3, to .include in your programs.
; It calls your subroutine brick and reads your table map.
; This file is read-only.

; wall: draw the bricks the table map lists, and count them in left
; changes: A, X, Y, the flags, $02, bnum, bcol, brow
wall:   lda #0
        sta bnum        ; start with the table's first byte
        sta left        ; no brick counted yet
        lda #5
        sta brow        ; the first row of bricks: row 5
wrow:   lda #4
        sta bcol        ; a row's first brick: column 4
wone:   ldx bnum
        lda map,x       ; this brick's byte
        beq wskip       ; 0: no brick here
        sta $02         ; its colour
        jsr brick
        inc left        ; one more brick
wskip:  inc bnum        ; the next byte of the table
        clc
        lda bcol
        adc #4          ; the next brick: 4 columns on
        sta bcol
        cmp #36
        bne wone        ; 8 bricks per row, columns 4 to 35
        inc brow
        lda brow
        cmp #10
        bne wrow        ; 5 rows: rows 5 to 9
        rts
