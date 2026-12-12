; 4.3 Fill rows 6 and 7 with balls through a pointer in $FB/$FC
        * = $0810

        lda #$f0        ; $04F0, the start of row 6 (lesson 3.3):
        sta $fb         ; the low byte ...
        lda #$04
        sta $fc         ; ... and the high byte

        ldy #0          ; Y = the column
        lda #$51        ; a ball
loop:   sta ($fb),y     ; into the cell at $04F0 + Y
        iny
        cpy #80         ; 80 cells: rows 6 and 7
        bne loop
        rts             ; back to BASIC
