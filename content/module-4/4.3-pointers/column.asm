; 4.3 Make: draw a column of balls down the middle of the screen,
; column 20, from row 0 to row 24, through the pointer $FB/$FC.
        * = $0810

        lda #$00        ; $0400, the start of row 0
        sta $fb
        lda #$04
        sta $fc

        ldx #25         ; 25 rows
        rts             ; back to BASIC
