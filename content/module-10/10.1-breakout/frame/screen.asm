; screen.asm: the screen. plot and clear are lesson 4.5's.

; clear: fill the screen with spaces
; changes: A, X, the flags
clear:  lda #$20        ; a space
        ldx #0
cloop:  sta $0400,x
        sta $0500,x
        sta $0600,x
        sta $06e8,x
        inx
        bne cloop
        rts

; plot: put a character on the screen, in a colour
; in:      A = the screen code, X = the column, Y = the row,
;          $02 = the colour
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
        pla
        sta ($fb),y     ; the character on the screen
        pha
        lda $fc         ; the same cell in colour RAM is $D400 higher
        clc
        adc #$d4
        sta $fc
        lda $02
        sta ($fb),y     ; the colour
        pla
        ldy $fd
        rts

; The addresses of the 25 rows of the screen.
rowlo:  .byte <$0400, <$0428, <$0450, <$0478, <$04a0
        .byte <$04c8, <$04f0, <$0518, <$0540, <$0568
        .byte <$0590, <$05b8, <$05e0, <$0608, <$0630
        .byte <$0658, <$0680, <$06a8, <$06d0, <$06f8
        .byte <$0720, <$0748, <$0770, <$0798, <$07c0
rowhi:  .byte >$0400, >$0428, >$0450, >$0478, >$04a0
        .byte >$04c8, >$04f0, >$0518, >$0540, >$0568
        .byte >$0590, >$05b8, >$05e0, >$0608, >$0630
        .byte >$0658, >$0680, >$06a8, >$06d0, >$06f8
        .byte >$0720, >$0748, >$0770, >$0798, >$07c0

; field: an empty screen with light grey walls: row 0, and columns 0
; and 39 down to row 23. Row 24 stays free for the status line.
; changes: A, X, Y, the flags, $02
field:  jsr clear
        lda #15         ; light grey
        sta $02
        lda #$a0        ; a solid block
        ldx #0
        ldy #0
ftop:   jsr plot        ; row 0, column X
        inx
        cpx #40
        bne ftop
        ldy #1
fside:  ldx #0
        jsr plot        ; row Y, column 0
        ldx #39
        jsr plot        ; row Y, column 39
        iny
        cpy #24
        bne fside
        rts
