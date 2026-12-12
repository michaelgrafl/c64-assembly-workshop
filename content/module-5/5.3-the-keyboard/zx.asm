; 5.3 Make: a ball on row 12 that moves one column left per frame while Z is
; held, one column right while X is held, and stops at the edges.
        * = $0810
col     = $c000         ; the ball's column

        sei             ; keep the KERNAL's interrupt out
        jsr clear       ; an empty screen
        lda #1          ; white
        sta $02
        lda #20
        sta col         ; start in the middle
        ldy #12         ; row 12

loop:   jsr wait        ; once per frame
        ldx col
        lda #$20        ; a space ...
        jsr plot        ; ... rubs out the ball
                        ; your code: Z moves left, X moves right
        stx col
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
