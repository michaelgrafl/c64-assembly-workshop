; 4.4 Make: draw a yellow line of balls from the top left corner diagonally
; down to row 24, column 24: in each row, the ball goes into the column with
; the same number as the row.
        * = $0810

        ldx #0          ; X = the row
loop:   lda rowlo,x     ; point $FB/$FC to row X
        sta $fb
        lda rowhi,x
        sta $fc
        txa
        tay             ; Y = the column, the same number as the row
        lda #$51        ; a ball
        sta ($fb),y
        lda $fc         ; the same cell in colour RAM is $D400 higher:
        clc
        adc #$d4        ; add $D4 to the high byte
        sta $fc
        lda #7          ; yellow
        sta ($fb),y
        inx             ; the next row
        cpx #25
        bne loop
        rts             ; back to BASIC

; The addresses of the 25 rows of the screen, $0400 + row * 40:
; their low bytes in rowlo, their high bytes in rowhi.
rowlo:  .byte <$0400, <$0428, <$0450, <$0478, <$04a0   ; rows 0-4
        .byte <$04c8, <$04f0, <$0518, <$0540, <$0568   ; rows 5-9
        .byte <$0590, <$05b8, <$05e0, <$0608, <$0630   ; rows 10-14
        .byte <$0658, <$0680, <$06a8, <$06d0, <$06f8   ; rows 15-19
        .byte <$0720, <$0748, <$0770, <$0798, <$07c0   ; rows 20-24
rowhi:  .byte >$0400, >$0428, >$0450, >$0478, >$04a0   ; rows 0-4
        .byte >$04c8, >$04f0, >$0518, >$0540, >$0568   ; rows 5-9
        .byte >$0590, >$05b8, >$05e0, >$0608, >$0630   ; rows 10-14
        .byte >$0658, >$0680, >$06a8, >$06d0, >$06f8   ; rows 15-19
        .byte >$0720, >$0748, >$0770, >$0798, >$07c0   ; rows 20-24
