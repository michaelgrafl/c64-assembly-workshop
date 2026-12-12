; 5.1 Make: a ball on row 12 that moves right to column 39, then left back
; to column 0, then right again, forever, one column per frame.
        * = $0810
col     = $c000         ; the ball's column
dir     = $c001         ; which way it moves: 0 = right, 1 = left

        sei             ; keep the KERNAL's interrupt out
        jsr clear       ; an empty screen
        lda #1          ; white
        sta $02
        lda #0
        sta col         ; start in column 0 ...
        sta dir         ; ... moving right
        ldy #12         ; row 12

loop:   jsr wait        ; once per frame
        ldx col
        lda #$20        ; a space ...
        jsr plot        ; ... rubs out the ball
        lda dir
        bne left        ; 1: moving left
        inx             ; one column right
        cpx #39         ; at the right edge now?
        bne store
        lda #1          ; then turn round
        sta dir
        jmp store
left:   dex             ; one column left
        bne store       ; not at column 0 yet
        lda #0          ; at the left edge: turn round
        sta dir
store:  stx col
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
