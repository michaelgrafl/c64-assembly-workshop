; Pong: you on the left with joystick 2, the computer on the right.
; The first to 3 points wins; fire starts a new match.
        * = $0810
pady1   = $c000         ; your paddle's Y (sprite 1)
pady2   = $c001         ; the computer's paddle's Y (sprite 2)
ballx   = $c010         ; the ball's X, its low 8 bits
ballxh  = $c011         ; the ball's X, bit 8
bally   = $c012         ; the ball's Y
dx      = $c013         ; X velocity, pixels per frame: low byte
dxh     = $c014         ; X velocity: high byte
dy      = $c015         ; Y velocity, pixels per frame
score1  = $c020         ; your points
score2  = $c021         ; the computer's points
serve   = $c022         ; frames until the ball flies
over    = $c023         ; 1 when the match is over

start:  sei             ; keep the KERNAL's interrupt out
        jsr field       ; the playfield
        lda #$80        ; the ball's picture at $2000
        sta $07f8
        lda #$81        ; the paddle's picture at $2040
        sta $07f9       ; for sprite 1
        sta $07fa       ; and sprite 2
        lda #1          ; all three white
        sta $d027
        sta $d028
        sta $d029
        lda #40
        sta $d002       ; your paddle's X: 40
        lda #<320
        sta $d004       ; the computer's X: 320, the low 8 bits
        lda #%00000100
        sta $d010       ; and bit 8, for sprite 2
        lda #130
        sta pady1       ; both paddles in the middle
        sta pady2
        lda #0
        sta score1      ; 0 : 0
        sta score2
        sta over
        lda #$fc
        sta dx
        lda #$ff
        sta dxh         ; dx = -4: towards you
        lda #1
        sta dy          ; dy = +1
        jsr newball
        jsr showscore
        jsr showball
        jsr showpads
        lda #%00000111
        sta $d015       ; sprites 0, 1 and 2 on

loop:   jsr wait        ; once per frame, below the playfield
        jsr showball    ; the sprites where the ball and paddles are
        jsr showpads
        lda over
        bne ended       ; the match is over
        jsr player
        jsr computer
        lda serve
        beq fly         ; the wait before the serve is over
        dec serve
        jmp loop
fly:    jsr moveball    ; add the velocity
        jsr bouncey     ; the top and bottom walls
        jsr hitpads     ; the paddles
        jsr goals       ; the side walls: a point
        jmp loop
ended:  lda $dc00       ; joystick 2
        and #%00010000  ; bit 4: fire
        bne loop        ; not held
        jmp start       ; a new match

; newball: the ball in the middle, to fly after 40 frames
; changes: A, the flags
newball:
        lda #176
        sta ballx
        lda #0
        sta ballxh      ; X 176
        lda #138
        sta bally       ; Y 138
        lda #40
        sta serve
        rts

        .include "paddles.asm"
        .include "score.asm"
        .include "ball.asm"
        .include "plot.asm"
        .include "field.asm"
        .include "pictures.asm"
