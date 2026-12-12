; 3.4 Fill row 0 with balls, each coloured by its column number
        * = $0810

        ldx #0          ; X = column, 0 to 39
loop:   lda #$51        ; a ball
        sta $0400,x
        txa             ; A = the column number
        and #$0f        ; keep its low 4 bits: 0 to 15, then 0 to 15 again
        sta $d800,x     ; that is the ball's colour
        inx             ; next column
        cpx #40
        bne loop
        rts             ; back to BASIC
