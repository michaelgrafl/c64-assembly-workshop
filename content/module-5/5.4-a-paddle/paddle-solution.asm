; 5.4 Make, the module project: the paddle moves one column per frame while
; joystick 2 is held left or right, and stops at the walls.
        * = $0810
paddle  = $c000         ; the column of the paddle's left end

        sei             ; keep the KERNAL's interrupt out
        jsr field       ; the playfield of lesson 4.5
        lda #1          ; the paddle is white
        sta $02
        lda #17
        sta paddle      ; in the middle

loop:   jsr wait        ; once per frame
        lda #$20        ; spaces ...
        jsr drawpad     ; ... rub out the paddle
        ldx paddle
        lda $dc00       ; joystick 2
        and #%00000100  ; bit 2: left
        bne notleft     ; not held
        cpx #1          ; against the left wall?
        beq notleft     ; then stay
        dex             ; one column left
notleft:
        lda $dc00
        and #%00001000  ; bit 3: right
        bne notright    ; not held
        cpx #34         ; against the right wall?
        beq notright
        inx             ; one column right
notright:
        stx paddle
        lda #$a0        ; solid blocks
        jsr drawpad
        jmp loop

; drawpad: draw the paddle, five characters on row 23 from column paddle
; in:      A = the character
; changes: X, Y, the flags
drawpad:
        ldx paddle      ; the left end
        ldy #23         ; row 23
        jsr plot        ; 1
        inx
        jsr plot        ; 2
        inx
        jsr plot        ; 3
        inx
        jsr plot        ; 4
        inx
        jsr plot        ; 5
        rts

; wait: wait until the beam reaches raster line 250
; changes: A, the flags
wait:   lda $d012       ; still on line 250 from the last pass?
        cmp #250
        beq wait        ; then let it go by
wait2:  lda $d012       ; the beam's line (its low 8 bits)
        cmp #250
        bne wait2       ; not line 250 yet
        rts

        .include "plot.asm"
        .include "field.asm"
