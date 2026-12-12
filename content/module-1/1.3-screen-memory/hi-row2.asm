; 1.3 Say hi at the start of row 2
        * = $0810
        .enc "screen"   ; from here on, 'h' means the screen code of H

        lda #'h'        ; A = screen code of H
        sta $0450       ; row 2, column 0: $0400 + 2 * 40 = $0400 + $50
        lda #'i'        ; A = screen code of I
        sta $0451       ; row 2, column 1
        lda #'!'        ; A = screen code of !
        sta $0452       ; row 2, column 2
        rts             ; back to BASIC
