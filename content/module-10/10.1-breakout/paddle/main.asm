; Breakout. Joystick 2 moves the paddle, fire serves the ball.
        * = $0810
paddle  = $c000         ; the column of the paddle's left end
tick    = $c02f         ; counts the frames

start:  sei             ; no interrupts while everything is set up
        lda #0          ; black
        sta $d020       ; the border
        sta $d021       ; and the background
        sta tick
        jsr setchars    ; the game's own characters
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
        jsr movepad     ; the paddle follows the joystick
done:   jmp $ea81       ; pull Y, X and A, and return

; newgame: the playfield and everything on it, as a game starts
; changes: A, X, Y, the flags, $02
newgame:
        jsr field
        lda #17
        sta paddle      ; the paddle in the middle
        jsr drawpad
        rts

        .include "screen.asm"
        .include "paddle.asm"
