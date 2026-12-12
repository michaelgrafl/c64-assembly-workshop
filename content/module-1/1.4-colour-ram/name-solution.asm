; 1.4 Make: your name in yellow, in row 12 from column 15 on
        * = $0810
        .enc "screen"

        ; row 12, column 15 is $0400 + 12 * 40 + 15 = $0400 + 495 = $05EF
        lda #'a'
        sta $05ef
        lda #'d'
        sta $05f0
        lda #'a'
        sta $05f1

        ; its colour is at $D800 + 495 = $D9EF
        lda #$07        ; yellow
        sta $d9ef
        sta $d9f0
        sta $d9f1
        rts             ; back to BASIC
