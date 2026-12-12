; 2.3 Make: fill the bottom row of the screen with hearts ($53)
        * = $0810

start:  ldx #$00        ; X = column counter
loop:   lda #$53        ; screen code for a heart
        sta $07c0,x     ; row 24 starts at $0400 + 24 * 40 = $07C0
        inx             ; next column
        cpx #40         ; done 40 yet?
        bne loop        ; no: go round again
        rts             ; yes: back to BASIC
