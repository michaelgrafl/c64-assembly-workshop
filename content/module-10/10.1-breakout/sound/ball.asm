; ball.asm: the ball, sprite 0.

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

; bouncex: turn round at the side walls, X 32 and X 328, but only when
; the ball flies towards the wall: the paddle can send it back to a wall
; it still touches, and turning it in every frame would keep it there
; out:     carry set = the ball hit a wall, carry clear = it did not
; changes: A, the flags
bouncex:
        lda dxh
        cmp #$80
        bcs bxleft      ; dx is negative: the ball flies left
        lda ballxh
        beq bxno        ; X 255 or less: far from the right wall
        lda ballx
        cmp #72         ; 256 + 72 = 328
        bcs turnx       ; X 328 or more: the right wall
bxno:   clc             ; no wall
        rts
bxleft: lda ballxh
        bne bxno        ; X 256 or more: far from the left wall
        lda ballx
        cmp #33
        bcs bxno        ; X 33 or more: not there yet
turnx:  sec             ; dx = 0 - dx, 16 bits
        lda #0
        sbc dx
        sta dx
        lda #0
        sbc dxh
        sta dxh
        sec             ; a wall
        rts

; bouncey: turn round at the top wall, Y 58
; out:     carry set = the ball hit the wall, carry clear = it did not
; changes: A, the flags
bouncey:
        lda bally
        cmp #59
        bcs yok         ; Y 59 or more: under the wall
        jsr turny
        sec             ; the wall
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

; ahead: the screen cell the ball flies into: the one over the middle
; of its top edge when it flies up, under the middle of its bottom
; edge when it flies down
; out:     col = its column (0-39), row = its row (0-24)
; changes: A, the flags
ahead:  sec
        lda ballx
        sbc #20         ; X + 4 - 24: the middle, from the screen's left
        sta col
        lda ballxh
        sbc #0          ; the borrow goes on into bit 8
        lsr             ; bit 8 into C ...
        ror col         ; ... and into the byte: divided by 2
        lsr col         ; by 4
        lsr col         ; by 8: the column
        lda dy
        cmp #$80
        bcs aup         ; dy is negative: the ball flies up
        sec
        lda bally
        sbc #42         ; the line under the ball: Y + 8 - 50
        jmp arow
aup:    sec
        lda bally
        sbc #51         ; the line over the ball: Y - 1 - 50
arow:   lsr
        lsr
        lsr             ; divided by 8: the row
        sta row
        rts

; look: read the screen at the cell col, row
; out:     A = the screen code there
; changes: Y, $FB, $FC, the flags
look:   ldy row
        lda rowlo,y     ; point $FB/$FC to the row
        sta $fb
        lda rowhi,y
        sta $fc
        ldy col
        lda ($fb),y     ; the cell
        rts
