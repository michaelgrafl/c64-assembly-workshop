; 0.3 Make the background red
        * = $0810

        lda #$02        ; colour 2: red
        sta $d021       ; store A in the background colour register
        rts             ; back to BASIC
