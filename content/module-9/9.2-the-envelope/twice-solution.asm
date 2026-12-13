; 9.2 Make: two pings, a C and then a G.
        * = $0810
        lda #15
        sta $d418       ; the volume
        lda #$06        ; attack 0, decay 6
        sta $d405
        lda #$00        ; sustain 0, release 0
        sta $d406

        lda #<4455      ; C
        sta $d400
        lda #>4455
        sta $d401
        lda #%00010001  ; triangle, the gate on: the first ping
        sta $d404

        ldx #25         ; 25 frames
one:    jsr wait
        dex
        bne one

        lda #%00010000  ; the gate off, so that it can go on again
        sta $d404
        lda #<6675      ; G
        sta $d400
        lda #>6675
        sta $d401
        lda #%00010001  ; triangle, the gate on: the second ping
        sta $d404

        ldx #25         ; 25 frames
two:    jsr wait
        dex
        bne two
        lda #%00010000  ; the gate off
        sta $d404
        rts

        .include "wait.asm"
