; 8.3 Make: the ball breaks the wall, a whole brick at a time, and left
; counts the bricks down.
        * = $0810
ballx   = $c010         ; the ball's X, its low 8 bits
ballxh  = $c011         ; the ball's X, bit 8
bally   = $c012         ; the ball's Y
dx      = $c013         ; X velocity, pixels per frame: low byte
dxh     = $c014         ; X velocity: high byte
dy      = $c015         ; Y velocity, pixels per frame
col     = $c016         ; the ball's cell: its column, 0 to 39
row     = $c017         ; and its row, 0 to 24
left    = $c023         ; how many bricks are left
bnum    = $c024         ; wall: the number of the brick in the table
bcol    = $c025         ; wall: the brick's column
brow    = $c026         ; wall: the brick's row

        sei             ; keep the KERNAL's interrupt out
        jsr field       ; the playfield
        jsr wall        ; and the bricks
        lda #$80        ; the ball's picture at $2000
        sta $07f8
        lda #1          ; white
        sta $d027
        lda #176
        sta ballx
        lda #0
        sta ballxh      ; X 176
        lda #150
        sta bally       ; Y 150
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
        jsr smash       ; a brick: take it away
        jsr turny       ; and turn round: dy = 0 - dy
        jmp loop

; smash: the ball has hit a brick: take the brick away
; in:      col, row = the ball's cell
; changes: A, X, Y, the flags
smash:  lda col
        and #%11111100  ; the brick's first column: 4, 8, 12, ...
        tax
        ldy row
        lda #$20        ; a space
        jsr plot        ; rub out its 4 cells
        inx
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        dec left        ; one brick fewer
        rts

; wall: draw the bricks the table map lists, and count them in left
; changes: A, X, Y, the flags, $02, bnum, bcol, brow
wall:   lda #0
        sta bnum        ; start with the table's first byte
        sta left        ; no brick counted yet
        lda #5
        sta brow        ; the first row of bricks: row 5
wrow:   lda #4
        sta bcol        ; a row's first brick: column 4
wone:   ldx bnum
        lda map,x       ; this brick's byte
        beq wskip       ; 0: no brick here
        sta $02         ; its colour
        jsr brick
        inc left        ; one more brick
wskip:  inc bnum        ; the next byte of the table
        clc
        lda bcol
        adc #4          ; the next brick: 4 columns on
        sta bcol
        cmp #36
        bne wone        ; 8 bricks per row, columns 4 to 35
        inc brow
        lda brow
        cmp #10
        bne wrow        ; 5 rows: rows 5 to 9
        rts

; brick: draw one brick, 4 solid blocks from column bcol on row brow
; in:      bcol, brow, $02 = the colour
; changes: A, X, Y, the flags
brick:  lda #$a0        ; a solid block
        ldx bcol
        ldy brow
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        rts

; The wall: one byte per brick, row by row, 8 bricks per row.
; 0 = no brick, anything else = the brick's colour.
map:    .byte 2, 2, 2, 2, 2, 2, 2, 2    ; row 5: red
        .byte 8, 8, 8, 0, 0, 8, 8, 8    ; row 6: orange, with a gap
        .byte 7, 7, 7, 7, 7, 7, 7, 7    ; row 7: yellow
        .byte 5, 5, 0, 5, 5, 0, 5, 5    ; row 8: green
        .byte 3, 3, 3, 3, 3, 3, 3, 3    ; row 9: cyan

        .include "cell.asm"
        .include "plot.asm"
        .include "field.asm"
        .include "ball.asm"
