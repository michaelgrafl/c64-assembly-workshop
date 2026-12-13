; 6.2 Modify: the ball moves right two pixels per frame from X 200,
; past X 255 to 256, and stops at X 336, the last column.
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
        lda #200
        sta ballx
        lda #0
        sta ballxh
        lda #%00000001
        sta $d015       ; sprite 0 on

loop:   jsr wait        ; once per frame
        lda ballx
        sta $d000       ; X, its low 8 bits
        lda ballxh
        sta $d010       ; bit 0: bit 8 of sprite 0's X
        lda ballxh
        beq move        ; X below 256: move on
        lda ballx
        cmp #80         ; 256 + 80 = 336?
        beq loop        ; then stay there
move:   clc             ; two pixels right:
        lda ballx       ; add 2 to the low byte
        adc #2
        sta ballx
        lda ballxh      ; and the carry to bit 8
        adc #0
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
