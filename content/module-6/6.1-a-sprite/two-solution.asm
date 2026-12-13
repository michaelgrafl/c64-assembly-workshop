; 6.1 Make: sprite 0 is a white ball near the middle of the screen.
; Sprite 1 shows the same picture: yellow, at X 100, Y 100.
        * = $0810

        lda #$80        ; $80 x 64 = $2000: where the picture is
        sta $07f8       ; sprite 0's pointer
        sta $07f9       ; sprite 1's pointer: the same picture
        lda #1          ; white
        sta $d027       ; sprite 0's colour
        lda #176
        sta $d000       ; sprite 0's X
        lda #138
        sta $d001       ; sprite 0's Y
        lda #7          ; yellow
        sta $d028       ; sprite 1's colour
        lda #100
        sta $d002       ; sprite 1's X
        sta $d003       ; sprite 1's Y
        lda #%00000011  ; bits 0 and 1: sprites 0 and 1
        sta $d015       ; switch them on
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
