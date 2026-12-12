; 1.2 Keep a number in free RAM and load it back
        * = $0810

        lda #$05        ; immediate: A = the number $05
        sta $c000       ; absolute: store A at $C000
        lda #$00        ; immediate: A = the number $00
        lda $c000       ; absolute: A = the byte at $C000
        sta $d020       ; absolute: border = A
        rts             ; back to BASIC
