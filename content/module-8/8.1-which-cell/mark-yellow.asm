; 8.1 Modify: the ball at X 60, Y 200, and its cell marked in yellow.
        * = $0810
ballx   = $c010         ; the ball's X, its low 8 bits
ballxh  = $c011         ; the ball's X, bit 8
bally   = $c012         ; the ball's Y
dx      = $c013         ; X velocity, pixels per frame: low byte
dxh     = $c014         ; X velocity: high byte
dy      = $c015         ; Y velocity, pixels per frame
col     = $c016         ; the ball's cell: its column, 0 to 39
row     = $c017         ; and its row, 0 to 24

        jsr clear       ; an empty screen
        lda #$80        ; the ball's picture at $2000
        sta $07f8
        lda #1          ; white
        sta $d027
        lda #<60
        sta ballx
        lda #>60
        sta ballxh      ; X 60
        lda #200
        sta bally       ; Y 200
        jsr showball
        lda #%00000001
        sta $d015       ; sprite 0 on
        jsr cell        ; which cell is the ball in?
        lda #7          ; yellow
        sta $02
        lda #$a0        ; a solid block
        ldx col
        ldy row
        jsr plot        ; mark the cell
        rts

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
        .include "ball.asm"
