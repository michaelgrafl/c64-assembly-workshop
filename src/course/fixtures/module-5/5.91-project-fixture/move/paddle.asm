; paddle.asm: drawing and moving the paddle
draw    ldx pos         ; three reverse spaces from column pos
        lda #$a0
        sta ROW,x
        sta ROW+1,x
        sta ROW+2,x
        rts

move    ldx pos         ; erase the paddle where it is
        lda #$20
        sta ROW,x
        sta ROW+1,x
        sta ROW+2,x
        lda JOY2
        and #%00000100  ; left
        bne noleft
        cpx #0
        beq noleft
        dex
noleft  lda JOY2
        and #%00001000  ; right
        bne noright
        cpx #37
        beq noright
        inx
noright stx pos
        rts
