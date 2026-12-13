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

loop:   jsr wait        ; once per frame, below the playfield
        jmp loop

        .include "paddles.asm"
        .include "score.asm"
        .include "ball.asm"
        .include "plot.asm"
        .include "field.asm"
        .include "pictures.asm"
