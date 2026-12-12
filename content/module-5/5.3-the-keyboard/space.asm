; 5.3 Run: a ball in the middle of the screen, there only while SPACE is
; held down.
        * = $0810
        sei             ; keep the KERNAL's interrupt out
        jsr clear       ; an empty screen
        lda #1          ; white
        sta $02
        ldx #20         ; column 20
        ldy #12         ; row 12

loop:   jsr wait        ; once per frame
        lda #%01111111  ; line 7 of the keyboard
        sta $dc00       ; select it
        lda $dc01       ; its 8 keys: a bit is 0 while held
        and #%00010000  ; bit 4: SPACE
        bne notheld     ; not 0: SPACE is not held
        lda #$51        ; held: a ball
        jmp show
notheld:
        lda #$20        ; not held: a space
show:   jsr plot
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
