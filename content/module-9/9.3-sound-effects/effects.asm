; 9.3 Run: a driver for sound effects. Every 32 frames the program
; plays effect 0.
        * = $0810
frame   = $c04f         ; counts the frames
sfxtime = $c050         ; frames until the effect ends; 0: none plays

        jsr sfxinit
        lda #0
        sta frame
loop:   jsr wait        ; once per frame
        jsr sfxtick     ; the driver's turn
        inc frame
        lda frame
        and #%00011111  ; 0 in every 32nd frame
        bne loop
        ldx #0          ; effect 0
        jsr sfx
        jmp loop

; sfxinit: get the SID ready for the effects
; changes: A, the flags
sfxinit:
        lda #15
        sta $d418       ; the volume
        lda #$00        ; attack 0, decay 0
        sta $d405
        lda #$f0        ; sustain 15, release 0
        sta $d406
        lda #0
        sta sfxtime     ; no effect plays
        rts

; sfx: start an effect
; in:      X = the effect's number
; changes: A, the flags
sfx:    lda #0
        sta $d404       ; the gate off, so that it can go on again
        sta $d400       ; the frequency value's low byte: 0
        lda efreq,x
        sta $d401       ; its high byte
        lda etime,x
        sta sfxtime     ; how many frames the effect plays
        lda ewave,x
        sta $d404       ; the waveform, and the gate on
        rts

; sfxtick: end the effect when its time is up. Call it once per frame.
; changes: A, the flags
sfxtick:
        lda sfxtime
        beq quiet       ; no effect plays
count:  dec sfxtime     ; one frame fewer
        bne quiet       ; not over yet
        lda #0
        sta $d404       ; over: the gate off
quiet:  rts

; The effects: one byte per effect in each table.
efreq:  .byte $20       ; the frequency value's high byte
ewave:  .byte %00010001 ; the waveform, with the gate bit
etime:  .byte 4         ; how many frames it plays

        .include "wait.asm"
