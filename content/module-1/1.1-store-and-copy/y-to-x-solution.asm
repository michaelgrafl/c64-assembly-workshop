; 1.1 Make: the border should get the colour that is in Y,
; but this program stores X. Copy Y into X.
        * = $0810

        ldy #$05        ; Y = 5 (green)
        ldx #$00        ; X = 0 (black)
        tya             ; A = Y
        tax             ; X = A
        stx $d020       ; border = X
        rts             ; back to BASIC
