; 5.2 Make: the ball moves with joystick 2 as before. Make it yellow while
; the fire button is held, and white again when it is let go.
        * = $0810
col     = $c000         ; the ball's column

        sei             ; keep the KERNAL's interrupt out
        jsr clear       ; an empty screen
        lda #1          ; white
        sta $02
        lda #20
        sta col         ; start in the middle
        ldy #12         ; row 12

loop:   jsr wait        ; once per frame
        ldx col
        lda #$20        ; a space ...
        jsr plot        ; ... rubs out the ball
        lda $dc00       ; joystick 2: a bit is 0 while held
        and #%00000100  ; bit 2: left
        bne notleft     ; not 0: left is not held
        cpx #0          ; at the left edge?
        beq notleft     ; then do not move
        dex             ; one column left
notleft:
        lda $dc00       ; joystick 2 again
        and #%00001000  ; bit 3: right
        bne notright    ; not held
        cpx #39         ; at the right edge?
        beq notright
        inx             ; one column right
notright:
        stx col
        lda $dc00
        and #%00010000  ; bit 4: fire
        bne notfire     ; not held
        lda #7          ; held: yellow
        jmp colour
notfire:
        lda #1          ; white
colour: sta $02         ; the colour for plot
        lda #$51        ; a ball
        jsr plot
        jmp loop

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
