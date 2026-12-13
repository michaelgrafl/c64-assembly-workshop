; bricks.asm: the bricks of lessons 8.2 to 8.4, to .include in your
; programs. It reads your table map. From lesson 9.3 on, hitbrick says
; in the carry flag whether a brick was hit. This file is read-only.

; setchars: copy the ROM's characters to $3000, put the game's five
; characters over the copy, and make the VIC-II read them there.
; Call it with interrupts off (after sei).
; changes: A, X, the flags
setchars:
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

        ldx #0
own:    lda mine,x      ; the game's characters over the copy,
        sta $3200,x     ; from screen code $40 on: $3000 + $40 * 8
        inx
        cpx #40
        bne own

        lda #%00011100  ; the screen at $0400, the characters at $3000
        sta $d018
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
        cmp #10
        bne wrow        ; 5 rows: rows 5 to 9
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


; hitbrick: if the middle of the ball is in a brick, take the brick away
; and turn the ball round. When the last brick is gone, draw a new wall.
; out:     carry set = a brick was hit, carry clear = none was
; changes: A, X, Y, the flags, $02, $FB, $FC, col, row
hitbrick:
        jsr cell        ; which cell is the ball in?
        jsr look        ; and what is in it?
        cmp #$40
        bcc hbno        ; less than $40: not a brick
        cmp #$43
        bcs hbno        ; $43 or more: not a brick
        jsr smash       ; $40, $41 or $42: a brick
        jsr turny       ; turn round: dy = 0 - dy
        lda left
        bne hbyes       ; there are bricks left
        jsr wall        ; a new wall
hbyes:  sec             ; a brick
        rts
hbno:   clc             ; no brick
        rts

; smash: take away the brick in the ball's cell
; in:      col, row = the ball's cell
; changes: A, X, Y, the flags
smash:  lda col
        and #%11111100  ; the brick's first column: 4, 8, 12, ...
        tax
        ldy row
        lda #$20        ; a space
        jsr plot        ; rub out its 4 cells
        inx
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        dec left        ; one brick fewer
        rts

; The characters: 8 bytes each, one per row of pixels, top row first.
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

