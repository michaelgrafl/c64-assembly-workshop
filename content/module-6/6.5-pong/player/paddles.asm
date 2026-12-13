; paddles.asm: the two paddles, sprites 1 and 2.

; showpads: put sprites 1 and 2 where the paddles are
; changes: A, the flags
showpads:
        lda pady1
        sta $d003       ; sprite 1's Y
        lda pady2
        sta $d005       ; sprite 2's Y
        rts

; player: joystick 2 moves your paddle, 4 pixels per frame,
; between Y 58 and Y 218
; changes: A, the flags
player: lda $dc00
        and #%00000001  ; bit 0: up
        bne notup       ; not held
        lda pady1
        cmp #59
        bcc notup       ; Y 58: at the top wall
        sec
        sbc #4
        sta pady1
notup:  lda $dc00
        and #%00000010  ; bit 1: down
        bne notdown     ; not held
        lda pady1
        cmp #218
        bcs notdown     ; Y 218: at the bottom wall
        clc
        adc #4
        sta pady1
notdown:
        rts
