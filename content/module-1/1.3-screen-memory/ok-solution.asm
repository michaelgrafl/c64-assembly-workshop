; 1.3 Make: write OK in the bottom right corner of the screen
        * = $0810
        .enc "screen"

        lda #'o'
        sta $07e6       ; row 24, column 38: $0400 + 24 * 40 + 38 = $0400 + 998
        lda #'k'
        sta $07e7       ; row 24, column 39: the last cell of the screen
        rts             ; back to BASIC
