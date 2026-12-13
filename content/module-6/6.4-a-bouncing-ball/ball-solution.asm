; 6.4 Make, the module project: the ball flies 2 pixels across and 2 down
; per frame and bounces off all four walls of the playfield.
        * = $0810
ballx   = $c010         ; the ball's X, its low 8 bits
ballxh  = $c011         ; the ball's X, bit 8
bally   = $c012         ; the ball's Y
dx      = $c013         ; X velocity, pixels per frame: low byte
dxh     = $c014         ; X velocity: high byte
dy      = $c015         ; Y velocity, pixels per frame

        sei             ; keep the KERNAL's interrupt out
        jsr field       ; the playfield of lesson 4.5
        lda #$80        ; the ball's picture at $2000
        sta $07f8
        lda #1          ; white
        sta $d027
        lda #<280       ; X 280: the low 8 bits
        sta ballx
        lda #>280       ; and bit 8
        sta ballxh
        lda #200
        sta bally       ; Y 200
        lda #2
        sta dx
        lda #0
        sta dxh         ; dx = +2
        lda #2
        sta dy          ; dy = +2
        jsr showball
        lda #%00000001
        sta $d015       ; sprite 0 on

loop:   jsr wait        ; once per frame, below the playfield
        jsr showball    ; the sprite where the ball is
        jsr moveball    ; add the velocity
        jsr bouncex     ; turn round at the side walls
        jsr bouncey     ; and at the top and bottom walls
        jmp loop

; showball: put sprite 0 where the ball is
; changes: A, the flags
showball:
        lda ballx
        sta $d000       ; X, its low 8 bits
        lda ballxh
        sta $d010       ; bit 0: bit 8 of sprite 0's X
        lda bally
        sta $d001
        rts

; moveball: add the velocity to the position
; changes: A, the flags
moveball:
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
        rts

; bouncex: turn round at the side walls, X 32 and X 328
; changes: A, the flags
bouncex:
        lda ballxh
        bne right       ; X 256 or more: test the right wall
        lda ballx
        cmp #33
        bcc turnx       ; X 32 or less: the left wall
        rts
right:  lda ballx
        cmp #72         ; 256 + 72 = 328
        bcs turnx       ; X 328 or more: the right wall
        rts
turnx:  sec             ; dx = 0 - dx, 16 bits
        lda #0
        sbc dx
        sta dx
        lda #0
        sbc dxh
        sta dxh
        rts

; bouncey: turn round at the top and bottom walls, Y 58 and Y 234
; changes: A, the flags
bouncey:
        lda bally
        cmp #234
        bcs turny       ; Y 234 or more: the bottom wall
        cmp #59
        bcs yok         ; Y 59 or more: inside
turny:  sec             ; dy = 0 - dy
        lda #0
        sbc dy
        sta dy
yok:    rts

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
        .include "field.asm"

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
