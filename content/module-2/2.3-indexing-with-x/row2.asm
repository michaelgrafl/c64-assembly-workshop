; 2.3 Modify: fill the second row of the screen
        * = $0810

start:  ldx #$00        ; X = column counter
loop:   lda #$51        ; screen code for a ball
        sta $0428,x     ; store at $0428 + X: row 1
        inx             ; next column
        cpx #40         ; done 40 yet?
        bne loop        ; no: go round again
        rts             ; yes: back to BASIC
