; 6.3 Make: the ball flies down and to the right, and turns round at
; the bottom of the text area, Y 242, and at the top, Y 50.
        * = $0810
ballx   = $c010         ; the ball's X, its low 8 bits
ballxh  = $c011         ; the ball's X, bit 8
bally   = $c012         ; the ball's Y
dx      = $c013         ; X velocity, pixels per frame: low byte
dxh     = $c014         ; X velocity: high byte
dy      = $c015         ; Y velocity, pixels per frame

        sei             ; keep the KERNAL's interrupt out
        jsr clear       ; an empty screen
        lda #$80        ; the picture at $2000
        sta $07f8
        lda #1          ; white
        sta $d027
        lda #40
        sta ballx
        lda #0
        sta ballxh      ; X 40
        lda #150
        sta bally       ; Y 150
        lda #1
        sta dx
        lda #0
        sta dxh         ; dx = +1
        lda #2
        sta dy          ; dy = +2
        lda #%00000001
        sta $d015       ; sprite 0 on

loop:   jsr wait        ; once per frame
        lda ballx       ; show the ball where it is
        sta $d000
        lda ballxh
        sta $d010
        lda bally
        sta $d001
        clc             ; X = X + dx, 16 bits
        lda ballx
        adc dx
        sta ballx
        lda ballxh
        adc dxh
        sta ballxh
        clc             ; Y = Y + dy
        lda bally
        adc dy
        sta bally
        lda bally
        cmp #242        ; at the bottom, Y 242 or more?
        bcs turn        ; then turn round
        cmp #51         ; inside, Y 51 or more?
        bcs fine        ; then fly on
turn:   sec             ; dy = 0 - dy
        lda #0
        sbc dy
        sta dy
fine:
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
