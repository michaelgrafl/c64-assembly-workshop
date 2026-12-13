; 9.1 Make: play the eight notes of the table, one after the other,
; each for 12 frames. Then end the last note.
        * = $0810
        lda #15
        sta $d418       ; the volume: 15, the loudest
        lda #$f0        ; hold a note at full level (lesson 9.2)
        sta $d406
        lda #%00010001  ; a triangle wave, the gate on
        sta $d404

        ldx #0          ; the offset of the note in the table
next:   lda notes,x     ; the note's low byte
        sta $d400
        lda notes+1,x   ; and its high byte
        sta $d401
        ldy #12         ; 12 frames
hold:   jsr wait
        dey
        bne hold
        inx             ; 2 bytes per note
        inx
        cpx #16         ; 8 notes
        bne next

        lda #%00010000  ; the gate off: the last note ends
        sta $d404
        rts

; The frequency values of C, D, E, F, G, A, B and the next C.
notes:  .word 4455, 5001, 5613, 5947, 6675, 7493, 8410, 8910

        .include "wait.asm"
