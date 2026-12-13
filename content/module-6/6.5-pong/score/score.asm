; score.asm: points and the score on the screen.

; goals: when the ball reaches a side wall, the other side gets a
; point and the ball goes back to the middle.
; changes: A, X, Y, the flags, $02
goals:  lda ballxh
        bne gright      ; X 256 or more: test the right wall
        lda ballx
        cmp #33
        bcs gno         ; X 33 or more: still in play
        inc score2      ; the left wall: a point for the computer
        jmp point
gright: lda ballx
        cmp #72         ; 256 + 72 = 328
        bcc gno         ; X 327 or less: still in play
        inc score1      ; the right wall: a point for you
point:  jsr showscore
        jsr newball
gno:    rts

; showscore: both scores as digits in the top wall
; changes: A, X, Y, the flags, $02
showscore:
        lda #1          ; white
        sta $02
        ldy #0          ; row 0
        lda score1
        clc
        adc #$30        ; the digit's screen code
        ldx #17
        jsr plot
        lda score2
        clc
        adc #$30
        ldx #22
        jsr plot
        rts
