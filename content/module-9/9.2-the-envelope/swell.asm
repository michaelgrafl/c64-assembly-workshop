; 9.2 Run: a note that swells, settles, holds and fades.
        * = $0810
        lda #15
        sta $d418       ; the volume
        lda #<7493      ; the A at 440 Hz
        sta $d400
        lda #>7493
        sta $d401
        lda #$88        ; attack 8, decay 8
        sta $d405
        lda #$8a        ; sustain 8, release 10
        sta $d406
        lda #%00100001  ; sawtooth, the gate on
        sta $d404

        ldx #40         ; keep the gate on for 40 frames
hold:   jsr wait
        dex
        bne hold

        lda #%00100000  ; the gate off
        sta $d404

        ldx #100        ; 100 frames for the note to fade
fade:   jsr wait
        dex
        bne fade
        rts

        .include "wait.asm"
