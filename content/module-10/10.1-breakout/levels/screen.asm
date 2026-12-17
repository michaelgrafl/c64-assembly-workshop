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

; status: write the status line on row 24, in white
; changes: A, X, Y, the flags, $02
status: ldx #0
stloop: lda sttext,x
        sta $07c0,x     ; row 24
        lda #1          ; white
        sta $dbc0,x
        inx
        cpx #40
        bne stloop
        jsr showscore
        jsr showlives
        jsr showlevel
        rts

; title: write the title's two lines, in white
; changes: A, X, the flags
title:  ldx #0
tiloop: lda titext,x
        sta $05c8,x     ; row 11, from column 16
        lda prtext,x
        sta $0617,x     ; row 13, from column 15
        lda #1          ; white
        sta $d9c8,x
        sta $da17,x
        inx
        cpx #10
        bne tiloop
        rts

; notitle: rub the title's two lines out
; changes: A, X, the flags
notitle:
        lda #$20        ; a space
        ldx #0
ntloop: sta $05c8,x
        sta $0617,x
        inx
        cpx #10
        bne ntloop
        rts

        .enc "screen"
sttext: .text " score 000000    balls 3      level 1   "
gotext: .text "game over"
titext: .text "breakout  "
prtext: .text "press fire"

; setchars: copy the ROM's characters to $3000, put the game's five
; characters over the copy, and make the VIC-II read them there.
; Call it with interrupts off.
; changes: A, X, the flags
setchars:
        lda $01
        and #%11111011  ; bit 2 clear: the character ROM at $D000
        sta $01
        ldx #0
copy:   lda $d000,x     ; its first 2 KB, 256 characters,
        sta $3000,x     ; to $3000-$37FF
        lda $d100,x
        sta $3100,x
        lda $d200,x
        sta $3200,x
        lda $d300,x
        sta $3300,x
        lda $d400,x
        sta $3400,x
        lda $d500,x
        sta $3500,x
        lda $d600,x
        sta $3600,x
        lda $d700,x
        sta $3700,x
        inx
        bne copy
        lda $01
        ora #%00000100  ; bit 2 set: the I/O chips again
        sta $01
        ldx #0
own:    lda mine,x      ; the game's characters over the copy,
        sta $3200,x     ; from screen code $40 on: $3000 + $40 * 8
        inx
        cpx #40
        bne own
        lda #%00011100  ; the screen at $0400, the characters at $3000
        sta $d018
        rts

; The characters: 8 bytes each, one per row of pixels.
mine:
; screen code $40: the left end of a brick
        .byte %01111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %01111111
        .byte %00000000
; screen code $41: the middle of a brick
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %00000000
; screen code $42: the right end of a brick
        .byte %11111100
        .byte %11111110
        .byte %11111110
        .byte %11111110
        .byte %11111110
        .byte %11111110
        .byte %11111100
        .byte %00000000
; screen code $43: the paddle's left end
        .byte %00111111
        .byte %01111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %01111111
        .byte %00111111
; screen code $44: the paddle's right end
        .byte %11111100
        .byte %11111110
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111111
        .byte %11111110
        .byte %11111100
