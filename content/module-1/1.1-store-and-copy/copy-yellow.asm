; 1.1 Copy a colour from X to A
        * = $0810

        lda #$02        ; A = 2 (red)
        ldx #$07        ; X = 7 (yellow)
        txa             ; copy X into A
        stx $d020       ; border = X
        sta $c000       ; keep a copy of A in free RAM
        rts             ; back to BASIC
