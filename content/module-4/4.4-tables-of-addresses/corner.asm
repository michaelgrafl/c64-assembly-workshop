; 4.4 A ball in the bottom right corner, row 24, column 39
        * = $0810

        ldx #24         ; the row
        lda rowlo,x     ; the low byte of row 24's address ...
        sta $fb
        lda rowhi,x     ; ... and its high byte
        sta $fc         ; $FB/$FC now point to row 24
        ldy #39         ; the column
        lda #$51        ; a ball
        sta ($fb),y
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
