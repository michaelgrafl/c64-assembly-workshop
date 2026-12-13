; ball.asm: the ball's routines of lesson 6.4, to .include in Pong.
; This file is read-only. showball is new: it leaves the other
; sprites' bits in $D010 alone.

; showball: put sprite 0 where the ball is
; changes: A, the flags
showball:
        lda ballx
        sta $d000       ; X, its low 8 bits
        lda $d010
        and #%11111110  ; clear bit 0, keep the other sprites' bits
        ora ballxh      ; ballxh is 0 or 1: bit 8 of the ball's X
        sta $d010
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
