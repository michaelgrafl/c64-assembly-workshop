; Breakout. Joystick 2 moves the paddle, fire serves the ball.
        * = $0810
paddle  = $c000         ; the column of the paddle's left end
ballx   = $c010         ; the ball's X, its low 8 bits
ballxh  = $c011         ; the ball's X, bit 8
bally   = $c012         ; the ball's Y
dx      = $c013         ; X velocity, pixels per frame: low byte
dxh     = $c014         ; X velocity: high byte
dy      = $c015         ; Y velocity, pixels per frame
col     = $c016         ; the cell ahead of the ball: its column
row     = $c017         ; and its row
left    = $c023         ; how many bricks are left
bnum    = $c024         ; wall: the number of the brick in the table
bcol    = $c025         ; wall: the brick's column
brow    = $c026         ; wall: the brick's row
tick    = $c02f         ; counts the frames
state   = $c030         ; 0 = the ball waits on the paddle,
                        ; 1 = it flies, 2 = game over
lives   = $c032         ; balls left
score   = $c033         ; 3 bytes, two decimal digits in each,
                        ; the lowest two first
level   = $c036         ; the level, from 1, two decimal digits
fireold = $c037         ; the fire button a frame ago
jump    = $c040         ; 2 bytes: the address of the state's code
sfxtime = $c050         ; frames until the effect ends; 0: none plays
sfxfreq = $c051         ; the frequency value's high byte: our copy
sfxstep = $c052         ; what a frame adds to it

start:  sei             ; no interrupts while everything is set up
        lda #0          ; black
        sta $d020       ; the border
        sta $d021       ; and the background
        sta tick
        jsr setchars    ; the game's own characters
        jsr sfxinit     ; the SID ready for the effects
        lda #$80        ; the ball's picture at $2000
        sta $07f8
        lda #1          ; white
        sta $d027
        lda #%00010000
        sta fireold     ; the fire button is not held yet
        jsr newgame

        lda #$7f
        sta $dc0d       ; CIA 1: no more timer interrupts
        lda $dc0d       ; and forget one that is waiting
        lda #<frame     ; the interrupt goes to frame
        sta $0314
        lda #>frame
        sta $0315
        lda #250        ; when the beam reaches raster line 250
        sta $d012
        lda $d011
        and #%01111111  ; bit 8 of that line is 0
        sta $d011
        lda #%00000001
        sta $d019       ; forget a raster interrupt that is waiting
        sta $d01a       ; the VIC-II may interrupt at a raster line
        cli
stay:   jmp stay        ; the game runs in the interrupt

; frame: the raster interrupt, once per frame
frame:  lda #%00000001
        sta $d019       ; seen
        inc tick
        jsr sfxtick     ; the sound driver's turn
        jsr showball    ; the sprite where the ball is
        jsr movepad     ; the paddle follows the joystick
        lda state
        asl             ; 2 bytes per address
        tax
        lda states,x    ; the address of this state's code
        sta jump
        lda states+1,x
        sta jump+1
        jmp (jump)
done:   jmp $ea81       ; pull Y, X and A, and return

states: .word serve, play, over

; State 0: the ball waits on the paddle for the fire button.
serve:  jsr onpaddle
        jsr fire
        bcc done        ; not pressed
        jsr notitle     ; the title's words go
        lda #2
        sta dx
        lda #0
        sta dxh         ; dx = +2
        lda #$fe        ; dy = -2: up
        ldx level
        cpx #2
        bcc slow        ; level 1
        lda #$fd        ; from level 2 on: dy = -3
slow:
        sta dy
        lda #1
        sta state       ; the ball flies
        jmp done

; State 1: the ball flies.
play:   jsr moveball
        lda bally
        cmp #234
        bcs miss        ; past the paddle: the ball is lost
        jsr bouncex     ; the side walls
        jsr bounced
        jsr bouncey     ; the top wall
        jsr bounced
        jsr hitpad      ; the paddle
        jsr bounced
        jsr hitbrick    ; the bricks
        bcc nobrick     ; no brick was hit
        ldx #1          ; effect 1: a brick breaks
        jsr sfx
nobrick:
        jmp done
miss:
        ldx #2          ; effect 2: the ball is lost
        jsr sfx
        dec lives       ; one ball fewer
        jsr showlives
        lda lives
        beq gameover    ; that was the last one
        lda #0
        sta state       ; back onto the paddle
        jmp done
gameover:
        lda #%00000000
        sta $d015       ; the ball off
        ldx #0          ; write GAME OVER in white
goloop: lda gotext,x
        sta $05ef,x     ; row 12, from column 15
        lda #1
        sta $d9ef,x
        inx
        cpx #9          ; nine characters
        bne goloop
        lda #2
        sta state       ; game over
        jmp done

; State 2, game over: wait for the fire button, then start again.
over:   jsr fire
        bcs again       ; pressed
        jmp done
again:  jsr newgame
        jmp done

; fire: is the fire button of joystick 2 pressed, and was it not a
; frame ago?
; out:     carry set = yes, carry clear = no
; changes: A, Y, the flags
fire:   lda $dc00       ; joystick 2
        and #%00010000  ; bit 4: fire, 0 while held
        tay
        cmp fireold
        sty fireold     ; for the next frame
        beq nofire      ; as it was a frame ago
        tya
        bne nofire      ; let go, not pressed
        sec
        rts
nofire: clc
        rts

; newgame: the playfield and everything on it, as a game starts
; changes: A, X, Y, the flags, $02
newgame:
        jsr field
        lda #17
        sta paddle      ; the paddle in the middle
        jsr drawpad
        lda #0
        sta state       ; the ball waits on the paddle
        jsr onpaddle
        jsr showball
        lda #%00000001
        sta $d015       ; the ball on
        lda #1
        sta level
        jsr wall
        lda #0
        sta score       ; no points
        sta score+1
        sta score+2
        lda #3
        sta lives       ; three balls
        jsr status
        jsr title
        rts

        .include "screen.asm"
        .include "paddle.asm"
        .include "ball.asm"
        .include "bricks.asm"
        .include "score.asm"
        .include "sound.asm"
        .include "pictures.asm"
