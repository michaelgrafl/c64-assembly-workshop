; 2.4 Now colour the row white, counting DOWN
        * = $0810

start:  ldx #$00
loop:   lda #$51
        sta $0400,x
        inx
        cpx #40
        bne loop

        ldx #40         ; start at the far end
colour: lda #$01        ; white
        sta $d7ff,x     ; colour RAM: X = 40 ... 1 stores at $D827 ... $D800
        dex             ; Z set at 0
        bne colour
        rts
