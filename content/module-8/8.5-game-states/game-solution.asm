; 8.5 Make, the module project: the ball breaks bricks. Three balls; the
; top wall shows how many are left. After the last one: GAME OVER, until
; the fire button starts a new game.
        * = $0810
paddle  = $c000         ; the column of the paddle's left end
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
state   = $c030         ; the game's state: 0 = title, 1 = playing,
                        ; 2 = the ball is lost, 3 = game over
timer   = $c031         ; frames until the state ends
lives   = $c032         ; balls left
jump    = $c040         ; 2 bytes: the address of the state's code

        sei             ; keep the KERNAL's interrupt out
        jsr setchars    ; the characters of lesson 8.4
        lda #$80        ; the ball's picture at $2000
        sta $07f8
        lda #1          ; white
        sta $d027
        jsr totitle     ; start with the title

loop:   jsr wait        ; once per frame
        lda state
        asl             ; 2 bytes per address: state * 2
        tax
        lda states,x    ; the address of this state's code,
        sta jump        ; its low byte
        lda states+1,x
        sta jump+1      ; and its high byte
        jmp (jump)      ; go there

; The states' code, in the order of their numbers.
states: .word title, play, lost, over

; State 0, the title: wait for the fire button.
title:  lda $dc00       ; joystick 2
        and #%00010000  ; bit 4: fire
        bne loop        ; not held
        jsr newgame
        lda #1
        sta state       ; now playing
        jmp loop

; State 1, playing.
play:   jsr showball
        jsr movepad     ; the paddle follows the joystick
        jsr moveball
        lda bally
        cmp #234
        bcs miss        ; at the bottom wall: the ball is lost
        jsr bouncex     ; the side walls
        jsr bouncey     ; the top wall
        jsr hitbrick    ; the bricks
        jsr hitpad      ; the paddle
        jmp loop
miss:   lda #%00000000
        sta $d015       ; the ball off
        dec lives       ; one ball fewer
        jsr showlives
        lda #20
        sta timer       ; for 20 frames
        lda #2
        sta state       ; the ball is lost
        jmp loop

; State 2, the ball is lost: wait until the timer runs out, then serve
; the next ball, or end the game when there is none.
lost:   dec timer
        beq next        ; the wait is over
        jmp loop
next:   lda lives
        beq gameover    ; no ball left
        jsr serve
        lda #1
        sta state       ; playing again
        jmp loop
gameover:
        ldx #0          ; write GAME OVER in white
goloop: lda gotext,x
        sta $05ef,x     ; row 12, from column 15
        lda #1
        sta $d9ef,x
        inx
        cpx #9          ; nine characters
        bne goloop
        lda #3
        sta state       ; game over
        jmp loop

; State 3, game over: wait for the fire button, then start a new game.
over:   lda $dc00       ; joystick 2
        and #%00010000  ; bit 4: fire
        beq again       ; held
        jmp loop
again:  jsr newgame
        lda #1
        sta state       ; playing again
        jmp loop

; totitle: show the title screen and go to state 0
; changes: A, X, Y, the flags, $02
totitle:
        lda #%00000000
        sta $d015       ; the ball off
        jsr field       ; an empty playfield
        ldx #0          ; write PRESS FIRE in white
ttloop: lda tttext,x
        sta $05ef,x     ; row 12, from column 15
        lda #1
        sta $d9ef,x
        inx
        cpx #10         ; ten characters
        bne ttloop
        lda #0
        sta state       ; the title
        rts

; newgame: the playfield, the wall, the paddle and the first ball
; changes: A, X, Y, the flags, $02
newgame:
        jsr field
        jsr wall
        lda #17
        sta paddle      ; the paddle in the middle
        jsr drawpad
        lda #3
        sta lives       ; three balls
        jsr showlives
        jsr serve
        rts

; serve: put the ball under the wall, flying up and to the right
; changes: A, the flags
serve:  lda #176
        sta ballx
        lda #0
        sta ballxh      ; X 176
        lda #134
        sta bally       ; Y 134
        lda #2
        sta dx
        lda #0
        sta dxh         ; dx = +2
        lda #$fe
        sta dy          ; dy = -2: up
        jsr showball
        lda #%00000001
        sta $d015       ; the ball on
        rts

; showlives: the number of balls left as a digit in the top wall
; changes: A, X, Y, the flags, $02
showlives:
        lda #1          ; white
        sta $02
        lda lives
        clc
        adc #$30        ; the digit's screen code
        ldx #19
        ldy #0
        jsr plot
        rts

        .enc "screen"
tttext: .text "press fire"
gotext: .text "game over"

; The wall: one byte per brick, row by row, 8 bricks per row.
; 0 = no brick, anything else = the brick's colour.
map:    .byte 2, 2, 2, 2, 2, 2, 2, 2    ; row 5: red
        .byte 8, 8, 8, 0, 0, 8, 8, 8    ; row 6: orange, with a gap
        .byte 7, 7, 7, 7, 7, 7, 7, 7    ; row 7: yellow
        .byte 5, 5, 0, 5, 5, 0, 5, 5    ; row 8: green
        .byte 3, 3, 3, 3, 3, 3, 3, 3    ; row 9: cyan

        .include "bricks.asm"
        .include "paddle.asm"
        .include "cell.asm"
        .include "plot.asm"
        .include "field.asm"
        .include "ball.asm"
