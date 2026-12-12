; 0.3 Make the border red
        * = $0810

        lda #$02        ; colour 2: red
        sta $d020       ; store A in the border colour register
        rts             ; back to BASIC
