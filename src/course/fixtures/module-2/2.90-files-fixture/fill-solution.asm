; fill.asm: fill the top row with balls ($51)
fill:   ldx #0
        lda #$51
loop:   sta SCREEN,x
        inx
        cpx #40
        bne loop
        rts
