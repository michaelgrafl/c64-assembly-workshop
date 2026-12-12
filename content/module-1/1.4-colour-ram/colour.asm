; 1.4 Say hi, and colour the H yellow
        * = $0810
        .enc "screen"

        lda #'h'
        sta $0400       ; H in row 0, column 0
        lda #'i'
        sta $0401       ; I in row 0, column 1
        lda #$07        ; colour 7: yellow
        sta $d800       ; colour of row 0, column 0
        rts             ; back to BASIC
