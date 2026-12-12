; 3.6 Make, the module project: a 6-digit score.
; The score is 3 BCD bytes: $FB holds the lowest two digits, $FC the middle
; two and $FD the highest two. It starts at 009985.
; Add 250 points, then show all six digits at the top left of the screen.
        * = $0810

        lda #$85        ; score 009985: the lowest two digits ...
        sta $fb
        lda #$99        ; ... the middle two ...
        sta $fc
        lda #$00        ; ... and the highest two
        sta $fd

        rts             ; back to BASIC
