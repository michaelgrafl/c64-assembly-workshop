; 4.3 Make: draw a column of balls down the middle of the screen,
; column 20, from row 0 to row 24, through the pointer $FB/$FC.
        * = $0810

        lda #$00        ; $0400, the start of row 0
        sta $fb
        lda #$04
        sta $fc

        ldx #25         ; 25 rows
loop:   ldy #20         ; column 20 of the row the pointer is on
        lda #$51        ; a ball
        sta ($fb),y
        clc             ; move the pointer down a row: add 40
        lda $fb
        adc #40
        sta $fb
        lda $fc
        adc #0
        sta $fc
        dex             ; one row fewer to go
        bne loop
        rts             ; back to BASIC
