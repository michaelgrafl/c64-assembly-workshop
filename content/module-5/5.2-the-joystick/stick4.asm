; 5.2 Modify: the ball moves up and down as well, one row per frame, and
; stops at the top and bottom rows.
        * = $0810
col     = $c000         ; the ball's column
row     = $c001         ; the ball's row

        sei             ; keep the KERNAL's interrupt out
        jsr clear       ; an empty screen
        lda #1          ; white
        sta $02
        lda #20
        sta col         ; start in the middle
        lda #12
        sta row         ; of row 12

loop:   jsr wait        ; once per frame
        ldx col
        ldy row
        lda #$20        ; a space ...
        jsr plot        ; ... rubs out the ball
        lda $dc00       ; joystick 2: a bit is 0 while held
        and #%00000100  ; bit 2: left
        bne notleft     ; not 0: left is not held
        cpx #0          ; at the left edge?
        beq notleft     ; then do not move
        dex             ; one column left
notleft:
        lda $dc00       ; joystick 2 again
        and #%00001000  ; bit 3: right
        bne notright    ; not held
        cpx #39         ; at the right edge?
        beq notright
        inx             ; one column right
notright:
        lda $dc00
        and #%00000001  ; bit 0: up
        bne notup
        cpy #0          ; at the top row?
        beq notup
        dey             ; one row up
notup:  lda $dc00
        and #%00000010  ; bit 1: down
        bne notdown
        cpy #24         ; at the bottom row?
        beq notdown
        iny             ; one row down
notdown:
        stx col
        sty row
        lda #$51        ; a ball
        jsr plot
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
