; 8.1 Make: the ball leaves a trail of dots in the cells it flies
; through, right across the screen.
        * = $0810
ballx   = $c010         ; the ball's X, its low 8 bits
ballxh  = $c011         ; the ball's X, bit 8
bally   = $c012         ; the ball's Y
dx      = $c013         ; X velocity, pixels per frame: low byte
dxh     = $c014         ; X velocity: high byte
dy      = $c015         ; Y velocity, pixels per frame
col     = $c016         ; the ball's cell: its column, 0 to 39
row     = $c017         ; and its row, 0 to 24

        sei             ; keep the KERNAL's interrupt out
        jsr field       ; the playfield
        lda #$80        ; the ball's picture at $2000
        sta $07f8
        lda #1          ; white
        sta $d027
        lda #240
        sta ballx
        lda #0
        sta ballxh      ; X 240
        lda #100
        sta bally       ; Y 100
        lda #2
        sta dx
        lda #0
        sta dxh         ; dx = +2
        lda #1
        sta dy          ; dy = +1
        jsr showball
        lda #%00000001
        sta $d015       ; sprite 0 on
        lda #7          ; the trail is yellow
        sta $02

loop:   jsr wait        ; once per frame
        jsr showball
        jsr moveball
        jsr bouncex
        jsr bouncey
        jsr cell        ; which cell is the ball in?
        lda #$2e        ; a dot
        ldx col
        ldy row
        jsr plot        ; leave it there
        jmp loop

; cell: the screen cell under the middle of the ball
; out:     col = its column (0-39), row = its row (0-24)
; changes: A, the flags
cell:   sec
        lda ballx
        sbc #20         ; X + 4 - 24: the middle, from the screen's left edge
        sta col
        lda ballxh
        sbc #0          ; the borrow goes on into bit 8
        lsr             ; bit 8 into C ...
        ror col         ; ... and into the byte from the left: divided by 2
        lsr col         ; by 4
        lsr col         ; by 8: the column
        sec
        lda bally
        sbc #46         ; Y + 4 - 50: the middle, from the screen's top edge
        lsr
        lsr
        lsr             ; divided by 8: the row
        sta row
        rts

        .include "plot.asm"
        .include "field.asm"
        .include "ball.asm"
