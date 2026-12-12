; 4.5 Make, the module project: the playfield. Clear the screen, then draw a
; frame of light grey solid blocks around its edge with plot: all of row 0 and
; row 24, and column 0 and column 39 of the rows in between.
        * = $0810

        jsr clear       ; an empty screen
        lda #15         ; light grey
        sta $02         ; the colour plot uses
        lda #$a0        ; a solid block

        ldx #0          ; the top and bottom rows: X from 0 to 39
top:    ldy #0
        jsr plot        ; row 0, column X
        ldy #24
        jsr plot        ; row 24, column X
        inx
        cpx #40
        bne top

        ldy #1          ; the sides: Y from 1 to 23
side:   ldx #0
        jsr plot        ; row Y, column 0
        ldx #39
        jsr plot        ; row Y, column 39
        iny
        cpy #24
        bne side
        rts             ; back to BASIC

; clear: fill the screen with spaces
; changes: A, X, the flags
clear:  lda #$20        ; a space
        ldx #0
cloop:  sta $0400,x     ; four stores per pass reach all 1000 cells:
        sta $0500,x     ; $0400-$04FF, $0500-$05FF, $0600-$06FF
        sta $0600,x
        sta $06e8,x     ; and $06E8-$07E7, the last cell
        inx
        bne cloop       ; 256 passes, until X wraps round to 0
        rts

; plot: put a character on the screen, in a colour
; in:      A = the screen code, X = the column (0-39), Y = the row (0-24),
;          $02 = the colour (0-15)
; out:     A, X and Y as they were
; changes: $FB, $FC, $FD, the flags
plot:   pha             ; keep the character
        lda rowlo,y     ; point $FB/$FC to row Y
        sta $fb
        lda rowhi,y
        sta $fc
        sty $fd         ; keep the row
        txa
        tay             ; Y = the column
        pla             ; the character ...
        sta ($fb),y     ; ... on the screen
        pha             ; keep it once more
        lda $fc         ; the same cell in colour RAM is $D400 higher:
        clc
        adc #$d4        ; add $D4 to the high byte
        sta $fc
        lda $02         ; the colour ...
        sta ($fb),y     ; ... into colour RAM
        pla             ; the character again
        ldy $fd         ; the row again
        rts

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
