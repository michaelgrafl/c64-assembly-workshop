; 0.2 Make: leave A = 255, X = 128 and Y = 16, then return to BASIC
        * = $0810

        lda #$ff        ; A = 255
        ldx #$80        ; X = 128
        ldy #$10        ; Y = 16
        rts             ; back to BASIC
