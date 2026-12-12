; 3.6 Add 15 points to a score of 19 and show it in the top left corner
        * = $0810

        lda #$19        ; the score, 19, as a BCD number
        sed             ; decimal mode on
        clc
        adc #$15        ; + 15 points
        cld             ; decimal mode off again
        sta $fb         ; keep the score

        lsr             ; the high digit: move the high nibble down
        lsr
        lsr
        lsr
        ora #$30        ; digit 0 is screen code $30
        sta $0400       ; row 0, column 0
        lda $fb
        and #$0f        ; the low digit: keep the low nibble
        ora #$30
        sta $0401       ; row 0, column 1
        rts             ; back to BASIC
