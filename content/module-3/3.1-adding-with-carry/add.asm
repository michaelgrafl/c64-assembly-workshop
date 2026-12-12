; 3.1 Add 32 to 240. The sum, 272, does not fit in a byte.
        * = $0810

        lda #$f0        ; A = 240
        clc             ; clear the carry: add nothing extra
        adc #$20        ; A = A + 32 + C
        sta $c000       ; keep the result in free RAM
        rts             ; back to BASIC
