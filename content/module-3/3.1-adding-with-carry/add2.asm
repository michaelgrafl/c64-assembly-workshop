; 3.1 Add 15 to 240: 255, the largest sum that fits in a byte.
        * = $0810

        lda #$f0        ; A = 240
        clc             ; clear the carry: add nothing extra
        adc #$0f        ; A = A + 15 + C
        sta $c000       ; keep the result in free RAM
        rts             ; back to BASIC
