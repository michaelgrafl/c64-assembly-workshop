; 2.3 Fill the top row of the screen
        * = $0810

start:  ldx #$00        ; X = column counter
loop:   lda #$51        ; screen code for a ball
        sta $0400,x     ; store at $0400 + X
        inx             ; next column
        cpx #40         ; done 40 yet?
        bne loop        ; no: go round again
        rts             ; yes: back to BASIC
