; 6.1 Make: sprite 0 is a white ball near the middle of the screen.
; Show the same ball a second time, as sprite 1: yellow, at X 100, Y 100.
        * = $0810

        lda #$80        ; $80 x 64 = $2000: where the picture is
        sta $07f8       ; sprite 0's pointer
        lda #1          ; white
        sta $d027       ; sprite 0's colour
        lda #176
        sta $d000       ; sprite 0's X
        lda #138
        sta $d001       ; sprite 0's Y
        lda #%00000001  ; bit 0: sprite 0
        sta $d015       ; switch it on
        rts

        * = $2000       ; the picture: 128 x 64, a multiple of 64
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
