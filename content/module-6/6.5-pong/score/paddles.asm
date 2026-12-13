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

; computer: its paddle follows the ball, 2 pixels per frame, while
; the ball's Y is not between the paddle's Y + 2 and Y + 10
; changes: A, the flags
computer:
        lda bally
        sec
        sbc #2
        cmp pady2
        bcc cup         ; bally - 2 < pady2: the ball is higher
        lda bally
        sec
        sbc #10
        cmp pady2
        beq cstay       ; bally - 10 = pady2
        bcs cdown       ; bally - 10 > pady2: the ball is lower
cstay:  rts
cup:    lda pady2
        cmp #59
        bcc cstay       ; at the top wall
        dec pady2
        dec pady2
        rts
cdown:  lda pady2
        cmp #218
        bcs cstay       ; at the bottom wall
        inc pady2
        inc pady2
        rts

; hitpads: turn the ball round when it reaches a paddle; where it
; hits the paddle sets how steeply it flies on
; changes: A, X, the flags
hitpads:
        lda dxh         ; $FF flying left, 0 flying right
        beq hright      ; flying right: only the computer's paddle
        lda ballxh
        bne hno
        lda ballx
        cmp #45
        bcs hno         ; X 45 or more: not there yet
        cmp #37
        bcc hno         ; X 36 or less: past the paddle
        lda bally
        clc
        adc #7
        sec
        sbc pady1       ; 0 to 27 while they touch
        jmp hit
hright: lda ballxh
        beq hno
        lda ballx
        cmp #56         ; 256 + 56 = 312
        bcc hno         ; X 311 or less: not there yet
        cmp #64
        bcs hno         ; X 320 or more: past the paddle
        lda bally
        clc
        adc #7
        sec
        sbc pady2
hit:    cmp #28
        bcs hno         ; 28 or more: the paddle is not there
        lsr
        lsr
        lsr             ; 0 to 3: which quarter of the paddle
        tax
        lda steep,x
        sta dy
        sec             ; dx = 0 - dx, 16 bits
        lda #0
        sbc dx
        sta dx
        lda #0
        sbc dxh
        sta dxh
hno:    rts

; dy after a hit, from the top quarter of the paddle to the bottom
steep:  .byte $fd, $ff, 1, 3    ; -3, -1, +1, +3
