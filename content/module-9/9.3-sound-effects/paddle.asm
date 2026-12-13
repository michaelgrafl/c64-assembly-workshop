; paddle.asm: the paddle of lesson 5.4 with the round ends of lesson
; 8.4, on row 22. From lesson 9.3 on, hitpad says in the carry flag
; whether the ball hit the paddle. This file is read-only.

; movepad: move the paddle one column while joystick 2 is held left or
; right, between the walls
; changes: A, X, Y, the flags, $02
movepad:
        lda #$20        ; rub out the paddle: 5 spaces
        ldx paddle
        ldy #22
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        ldx paddle
        lda $dc00       ; joystick 2
        and #%00000100  ; bit 2: left
        bne mpnotl      ; not held
        cpx #1          ; against the left wall?
        beq mpnotl      ; then stay
        dex             ; one column left
mpnotl: lda $dc00
        and #%00001000  ; bit 3: right
        bne mpnotr      ; not held
        cpx #34         ; against the right wall?
        beq mpnotr
        inx             ; one column right
mpnotr: stx paddle      ; and draw it there

; drawpad: draw the paddle, 5 cells on row 22 from column paddle, white
; changes: A, X, Y, the flags, $02
drawpad:
        lda #1          ; white
        sta $02
        ldx paddle
        ldy #22
        lda #$43        ; its left end
        jsr plot
        inx
        lda #$a0        ; three solid blocks
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        inx
        lda #$44        ; its right end
        jsr plot
        rts

; hitpad: turn the ball round when it comes down on the paddle
; out:     carry set = the ball hit the paddle, carry clear = it did not
; changes: A, Y, the flags, $FB, $FC, row
hitpad: lda bally
        cmp #218
        bcc hpno        ; Y 217 or less: still above the paddle
        cmp #226
        bcs hpno        ; Y 226 or more: past it
        lda dy
        cmp #$80
        bcs hpno        ; dy is negative: the ball flies up
        lda #22
        sta row         ; look at row 22, under the ball's middle
        jsr look
        cmp #$20
        beq hpno        ; a space: the paddle is not there
        jsr turny       ; turn round: dy = 0 - dy
        sec             ; the paddle
        rts
hpno:   clc             ; not the paddle
        rts
