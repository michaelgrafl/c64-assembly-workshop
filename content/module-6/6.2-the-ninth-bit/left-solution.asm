; 6.2 Make: the ball starts at X 336, the last column, and moves left
; two pixels per frame, and stops at X 24, the first column.
        * = $0810
ballx   = $c010         ; the ball's X, its low 8 bits
ballxh  = $c011         ; the ball's X, bit 8: 0 or 1

        sei             ; keep the KERNAL's interrupt out
        jsr clear       ; an empty screen
        lda #$80        ; the picture at $2000
        sta $07f8
        lda #1          ; white
        sta $d027
        lda #138        ; Y 138: row 11
        sta $d001
        lda #80
        sta ballx
        lda #1
        sta ballxh
        lda #%00000001
        sta $d015       ; sprite 0 on

loop:   jsr wait        ; once per frame
        lda ballx
        sta $d000       ; X, its low 8 bits
        lda ballxh
        sta $d010       ; bit 0: bit 8 of sprite 0's X
        lda ballxh
        bne move        ; X 256 or more: move on
        lda ballx
        cmp #24         ; X 24?
        beq loop        ; then stay there
move:   sec             ; two pixels left:
        lda ballx       ; subtract 2 from the low byte
        sbc #2
        sta ballx
        lda ballxh      ; and the borrow from bit 8
        sbc #0
        sta ballxh
        jmp loop

; wait: wait until the beam reaches raster line 250
; changes: A, the flags
wait:   lda $d012       ; still on line 250 from the last pass?
        cmp #250
        beq wait        ; then let it go by
wait2:  lda $d012       ; the beam's line (its low 8 bits)
        cmp #250
        bne wait2       ; not line 250 yet
        rts

        .include "plot.asm"

        * = $2000       ; the ball's picture: pointer $80
; sprite "ball", hires: 1 = sprite colour, 0 = transparent
; 21 rows of 3 bytes and 1 byte to make 64. Its address must be a multiple of 64.
ball:
        .byte %00111100, %00000000, %00000000
        .byte %01111110, %00000000, %00000000
        .byte %11111111, %00000000, %00000000
        .byte %11111111, %00000000, %00000000
        .byte %11111111, %00000000, %00000000
        .byte %11111111, %00000000, %00000000
        .byte %01111110, %00000000, %00000000
        .byte %00111100, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte 0           ; padding: 64th byte
