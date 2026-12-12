; A ball (●) on row 12 that moves one column per frame while joystick 2 is held left or right,
; and stops at the screen's edges. It never returns to BASIC.
        * = $0810
pos     = $fb           ; column of the ball, 0 to 39
row     = $05e0         ; screen memory of row 12

        sei             ; no KERNAL interrupt: it could make the loop miss its raster line
        lda #20
        sta pos
frame   lda $d012       ; wait for raster line 250, once per frame
        cmp #250
        bne frame
        ldx pos
        lda #$20        ; erase the ball
        sta row,x
        lda $dc00       ; joystick 2: a bit is 0 while its direction is held
        and #%00000100  ; left
        bne noleft
        cpx #0
        beq noleft
        dex
noleft  lda $dc00
        and #%00001000  ; right
        bne noright
        cpx #39
        beq noright
        inx
noright stx pos
        lda #$51        ; draw the ball
        sta row,x
leave   lda $d012       ; wait until line 250 is over
        cmp #250
        beq leave
        jmp frame
