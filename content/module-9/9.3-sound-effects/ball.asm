; ball.asm: the ball of lesson 6.4, to .include in your programs.
; From lesson 9.3 on, bouncex and bouncey say in the carry flag
; whether the ball hit a wall.
; Include this file last: the picture at its end sets its own address.
; This file is read-only.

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
; out:     carry set = the ball hit a wall, carry clear = it did not
; changes: A, the flags
bouncex:
        lda ballxh
        bne right       ; X 256 or more: test the right wall
        lda ballx
        cmp #33
        bcc turnx       ; X 32 or less: the left wall
        clc             ; no wall
        rts
right:  lda ballx
        cmp #72         ; 256 + 72 = 328
        bcs turnx       ; X 328 or more: the right wall
        clc             ; no wall
        rts
turnx:  sec             ; dx = 0 - dx, 16 bits
        lda #0
        sbc dx
        sta dx
        lda #0
        sbc dxh
        sta dxh
        sec             ; a wall
        rts

; bouncey: turn round at the top and bottom walls, Y 58 and Y 234
; out:     carry set = the ball hit a wall, carry clear = it did not
; changes: A, the flags
bouncey:
        lda bally
        cmp #234
        bcs ywall       ; Y 234 or more: the bottom wall
        cmp #59
        bcs yok         ; Y 59 or more: inside
ywall:  jsr turny
        sec             ; a wall
        rts
yok:    clc             ; no wall
        rts

; turny: turn the ball round, up to down or down to up
; changes: A, the flags
turny:  sec             ; dy = 0 - dy
        lda #0
        sbc dy
        sta dy
        rts

; wait: wait until the beam reaches raster line 250
; changes: A, the flags
wait:   lda $d012       ; still on line 250 from the last pass?
        cmp #250
        beq wait        ; then let it go by
wait2:  lda $d012       ; the beam's line (its low 8 bits)
        cmp #250
        bne wait2       ; not line 250 yet
        rts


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
