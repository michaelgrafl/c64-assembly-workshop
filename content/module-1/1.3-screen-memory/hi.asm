; 1.3 Say hi in the top left corner
        * = $0810
        .enc "screen"   ; from here on, 'h' means the screen code of H

        lda #'h'        ; A = screen code of H
        sta $0400       ; row 0, column 0
        lda #'i'        ; A = screen code of I
        sta $0401       ; row 0, column 1
        lda #'!'        ; A = screen code of !
        sta $0402       ; row 0, column 2
        rts             ; back to BASIC
