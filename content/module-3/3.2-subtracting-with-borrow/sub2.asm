; 3.2 Take 5 away from 5. Nothing is left, and nothing was borrowed.
        * = $0810

        lda #5          ; A = 5
        sec             ; set the carry: nothing borrowed yet
        sbc #5          ; A = A - 5 - (1 - C)
        sta $c000       ; keep the result in free RAM
        rts             ; back to BASIC
