; 8.4 Make: a paddle with round ends: the characters $43 and $44.
        * = $0810
left    = $c023         ; how many bricks are left
bnum    = $c024         ; wall: the number of the brick in the table
bcol    = $c025         ; wall: the brick's column
brow    = $c026         ; wall: the brick's row

        sei             ; no interrupts while the I/O chips are away
        lda $01
        and #%11111011  ; bit 2 clear: the character ROM at $D000
        sta $01
        ldx #0
copy:   lda $d000,x     ; copy its first 2 KB, 256 characters,
        sta $3000,x     ; to $3000-$37FF
        lda $d100,x
        sta $3100,x
        lda $d200,x
        sta $3200,x
        lda $d300,x
        sta $3300,x
        lda $d400,x
        sta $3400,x
        lda $d500,x
        sta $3500,x
        lda $d600,x
        sta $3600,x
        lda $d700,x
        sta $3700,x
        inx
        bne copy
        lda $01
        ora #%00000100  ; bit 2 set: the I/O chips again
        sta $01
        cli

        ldx #0
own:    lda mine,x      ; your characters over the copy,
        sta $3200,x     ; from screen code $40 on: $3000 + $40 * 8
        inx
        cpx #40
        bne own

        lda #%00011100  ; the screen at $0400, the characters at $3000
        sta $d018

        jsr field       ; the playfield
        jsr wall        ; and the bricks
        lda #1          ; the paddle: white, on row 22,
        sta $02
        ldy #22
        ldx #17         ; columns 17 to 21
        lda #$43        ; its left end
        jsr plot
        inx
        lda #$a0        ; three solid blocks
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        inx
        lda #$44        ; its right end
        jsr plot
        rts

; brick: draw one brick, 4 cells from column bcol on row brow
; in:      bcol, brow, $02 = the colour
; changes: A, X, Y, the flags
brick:  ldx bcol
        ldy brow
        lda #$40        ; its left end
        jsr plot
        inx
        lda #$41        ; two middles
        jsr plot
        inx
        jsr plot
        inx
        lda #$42        ; its right end
        jsr plot
        rts

; Your characters: 8 bytes each, one per row of pixels, top row first.
mine:
; screen code $40: the left end of a brick
        .byte %01111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %01111111
        .byte %00000000
; screen code $41: the middle of a brick
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %00000000
; screen code $42: the right end of a brick
        .byte %11111100
        .byte %11111110
        .byte %11111110
        .byte %11111110
        .byte %11111110
        .byte %11111110
        .byte %11111100
        .byte %00000000
; screen code $43: the paddle's left end
        .byte %00111111
        .byte %01111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %01111111
        .byte %00111111
; screen code $44: the paddle's right end
        .byte %11111100
        .byte %11111110
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111110
        .byte %11111100

; The wall: one byte per brick, row by row, 8 bricks per row.
; 0 = no brick, anything else = the brick's colour.
map:    .byte 2, 2, 2, 2, 2, 2, 2, 2    ; row 5: red
        .byte 8, 8, 8, 0, 0, 8, 8, 8    ; row 6: orange, with a gap
        .byte 7, 7, 7, 7, 7, 7, 7, 7    ; row 7: yellow
        .byte 5, 5, 0, 5, 5, 0, 5, 5    ; row 8: green
        .byte 3, 3, 3, 3, 3, 3, 3, 3    ; row 9: cyan


        .include "wall.asm"
        .include "plot.asm"
        .include "field.asm"
