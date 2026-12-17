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

; onpaddle: put the ball on the middle of the paddle:
; X = 8 * paddle + 40, Y = 218
; changes: A, the flags
onpaddle:
        lda #0
        sta ballxh
        lda paddle
        asl
        asl
        asl             ; * 8: up to 272, bit 8 falls into C
        rol ballxh      ; and from C into the high byte
        clc
        adc #40
        sta ballx
        lda ballxh
        adc #0
        sta ballxh
        lda #218
        sta bally
        rts

; hitpad: when the ball comes down on the paddle, turn it round. Where
; it lands sets dx.
; out:     carry set = the ball hit the paddle, carry clear = it did not
; changes: A, X, Y, the flags, $FB, $FC, col, row
hitpad: lda dy
        cmp #$80
        bcs hpno        ; dy is negative: the ball flies up
        jsr ahead       ; the cell under the ball
        lda row
        cmp #22
        bne hpno        ; not the paddle's row
        jsr look
        cmp #$20
        beq hpno        ; a space: the paddle is not there
        jsr turny       ; turn round: dy = 0 - dy
        sec
        lda col
        sbc paddle      ; which of the paddle's cells: 0 to 4
        cmp #2
        beq hpyes       ; the middle: dx stays
        tax
        lda paddxl,x
        sta dx
        lda paddxh,x
        sta dxh
hpyes:  sec             ; the paddle
        rts
hpno:   clc             ; not the paddle
        rts

; dx for the paddle's cells, from the left: -3, -2, as it is, +2, +3
paddxl: .byte $fd, $fe, 0, 2, 3
paddxh: .byte $ff, $ff, 0, 0, 0
