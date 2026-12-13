; 8.3 Modify: a sixth row of bricks, light blue, on row 10.
        * = $0810
left    = $c023         ; how many bricks are left
bnum    = $c024         ; wall: the number of the brick in the table
bcol    = $c025         ; wall: the brick's column
brow    = $c026         ; wall: the brick's row

        jsr field       ; the playfield
        jsr wall        ; and the bricks
        rts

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
        cmp #11
        bne wrow        ; 6 rows: rows 5 to 10
        rts

; brick: draw one brick, 4 solid blocks from column bcol on row brow
; in:      bcol, brow, $02 = the colour
; changes: A, X, Y, the flags
brick:  lda #$a0        ; a solid block
        ldx bcol
        ldy brow
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        rts

; The wall: one byte per brick, row by row, 8 bricks per row.
; 0 = no brick, anything else = the brick's colour.
map:    .byte 2, 2, 2, 2, 2, 2, 2, 2    ; row 5: red
        .byte 8, 8, 8, 0, 0, 8, 8, 8    ; row 6: orange, with a gap
        .byte 7, 7, 7, 7, 7, 7, 7, 7    ; row 7: yellow
        .byte 5, 5, 0, 5, 5, 0, 5, 5    ; row 8: green
        .byte 3, 3, 3, 3, 3, 3, 3, 3    ; row 9: cyan
        .byte 14, 14, 14, 14, 14, 14, 14, 14  ; row 10: light blue

        .include "plot.asm"
        .include "field.asm"
