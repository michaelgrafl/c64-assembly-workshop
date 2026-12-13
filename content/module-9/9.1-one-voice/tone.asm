; 9.1 Run: one note for one second, the A at 440 Hz.
        * = $0810
        lda #15
        sta $d418       ; the volume: 15, the loudest
        lda #<7493      ; the note's frequency value: its low byte
        sta $d400
        lda #>7493      ; and its high byte
        sta $d401
        lda #$f0        ; hold the note at full level (lesson 9.2)
        sta $d406
        lda #%00100001  ; bit 5: a sawtooth wave. Bit 0, the gate: on
        sta $d404       ; the note starts

        ldx #50         ; 50 frames: one second
hold:   jsr wait
        dex
        bne hold

        lda #%00100000  ; the gate off: the note ends
        sta $d404
        rts

        .include "wait.asm"
