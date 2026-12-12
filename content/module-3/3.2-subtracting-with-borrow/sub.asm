; 3.2 Take 7 away from 5. The answer is below 0.
        * = $0810

        lda #5          ; A = 5
        sec             ; set the carry: nothing borrowed yet
        sbc #7          ; A = A - 7 - (1 - C)
        sta $c000       ; keep the result in free RAM
        rts             ; back to BASIC
