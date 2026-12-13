; 8.2 Modify: as the Run program, and it counts the bricks it has hit
; in hits.
        * = $0810
ballx   = $c010         ; the ball's X, its low 8 bits
ballxh  = $c011         ; the ball's X, bit 8
bally   = $c012         ; the ball's Y
dx      = $c013         ; X velocity, pixels per frame: low byte
dxh     = $c014         ; X velocity: high byte
dy      = $c015         ; Y velocity, pixels per frame
col     = $c016         ; the ball's cell: its column, 0 to 39
row     = $c017         ; and its row, 0 to 24
touch   = $c018         ; what $D01F said at the last hit
hits    = $c019         ; how many bricks the ball has hit

        sei             ; keep the KERNAL's interrupt out
        lda #0
        sta hits        ; no brick hit yet
        jsr field       ; the playfield
        lda #2          ; red
        sta $02
        lda #$a0        ; a solid block
        ldy #16         ; a row of bricks: row 16,
        ldx #4          ; columns 4 to 35
bricks: jsr plot
        inx
        cpx #36
        bne bricks
        lda #$80        ; the ball's picture at $2000
        sta $07f8
        lda #1          ; white
        sta $d027
        lda #176
        sta ballx
        lda #0
        sta ballxh      ; X 176
        lda #200
        sta bally       ; Y 200
        lda #2
        sta dx
        lda #0
        sta dxh         ; dx = +2
        lda #$fe
        sta dy          ; dy = -2: up
        jsr showball
        lda #%00000001
        sta $d015       ; sprite 0 on

loop:   jsr wait        ; once per frame
        jsr showball
        jsr moveball
        jsr bouncex
        jsr bouncey
        jsr cell        ; which cell is the ball in?
        jsr look        ; and what is in it?
        cmp #$20
        beq loop        ; a space: nothing to hit
        lda $d01f       ; what the VIC-II saw: sprites on characters
        sta touch
        lda #$20        ; a brick: rub it out
        ldx col
        ldy row
        jsr plot
        jsr turny       ; and turn round: dy = 0 - dy
        inc hits        ; one more
        jmp loop

        .include "cell.asm"
        .include "plot.asm"
        .include "field.asm"
        .include "ball.asm"
