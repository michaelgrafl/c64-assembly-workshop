; 9.1 Make: play the eight notes of the table, one after the other,
; each for 12 frames. Then end the last note.
        * = $0810
        lda #15
        sta $d418       ; the volume: 15, the loudest
        lda #$f0        ; hold a note at full level (lesson 9.2)
        sta $d406
        lda #%00010001  ; a triangle wave, the gate on
        sta $d404

; Your code: for each note, its two bytes into $D400 and $D401,
; then 12 frames of jsr wait. After the last note, the gate off.

        rts

; The frequency values of C, D, E, F, G, A, B and the next C.
notes:  .word 4455, 5001, 5613, 5947, 6675, 7493, 8410, 8910

        .include "wait.asm"
