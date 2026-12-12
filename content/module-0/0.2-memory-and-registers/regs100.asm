; 0.2 Put numbers into the three registers
        * = $0810

        lda #$05        ; A = $05 (hex)
        ldx #100        ; X = 100 (decimal)
        ldy #%00001111  ; Y = %00001111 (binary)
        rts             ; back to BASIC
