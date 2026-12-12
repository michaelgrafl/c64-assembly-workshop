; 5.1 Modify: the ball crosses row 12 at half the speed, one column every
; second frame, and stays at the right edge.
        * = $0810
col     = $c000         ; the ball's column: a byte of free RAM, with a name

        sei             ; keep the KERNAL's interrupt out
        jsr clear       ; an empty screen
        lda #1          ; white
        sta $02
        lda #0
        sta col         ; start in column 0
        ldy #12         ; row 12 (plot gives Y back)

loop:   jsr wait        ; wait two frames
        jsr wait
        ldx col
        lda #$20        ; a space ...
        jsr plot        ; ... rubs out the ball
        cpx #39         ; at the right edge?
        beq draw        ; then stay there
        inx             ; one column right
        stx col
draw:   lda #$51        ; a ball
        jsr plot
        jmp loop        ; and again, forever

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
