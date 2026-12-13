; cell.asm: the routines of lessons 8.1 and 8.2, to .include in your
; programs, before plot.asm. This file is read-only.

; cell: the screen cell under the middle of the ball
; out:     col = its column (0-39), row = its row (0-24)
; changes: A, the flags
cell:   sec
        lda ballx
        sbc #20         ; X + 4 - 24: the middle, from the screen's left edge
        sta col
        lda ballxh
        sbc #0          ; the borrow goes on into bit 8
        lsr             ; bit 8 into C ...
        ror col         ; ... and into the byte from the left: divided by 2
        lsr col         ; by 4
        lsr col         ; by 8: the column
        sec
        lda bally
        sbc #46         ; Y + 4 - 50: the middle, from the screen's top edge
        lsr
        lsr
        lsr             ; divided by 8: the row
        sta row
        rts

; look: read the screen at the ball's cell
; in:      col, row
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
