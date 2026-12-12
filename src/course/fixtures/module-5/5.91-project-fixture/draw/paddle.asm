; paddle.asm: drawing and moving the paddle
draw    ldx pos         ; three reverse spaces from column pos
        lda #$a0
        sta ROW,x
        sta ROW+1,x
        sta ROW+2,x
        rts
