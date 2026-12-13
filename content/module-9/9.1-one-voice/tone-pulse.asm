; 9.1 Modify: the C above it, as a pulse wave.
        * = $0810
        lda #15
        sta $d418       ; the volume: 15, the loudest
        lda #<8910      ; the frequency value of C: its low byte
        sta $d400
        lda #>8910      ; and its high byte
        sta $d401
        lda #$f0        ; hold the note at full level (lesson 9.2)
        sta $d406
        lda #8          ; the pulse width: $0800, half of $1000
        sta $d403
        lda #%01000001  ; bit 6: a pulse wave. Bit 0, the gate: on
        sta $d404       ; the note starts

        ldx #50         ; 50 frames: one second
hold:   jsr wait
        dex
        bne hold

        lda #%01000000  ; the gate off: the note ends
        sta $d404
        rts

        .include "wait.asm"
