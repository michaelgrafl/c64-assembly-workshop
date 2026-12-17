; paddle.asm: the paddle, five cells on row 22.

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
