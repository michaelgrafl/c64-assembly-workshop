; 9.3 Modify: effects that slide. Every 32 frames the program plays
; effect 1, a falling tone.
        * = $0810
frame   = $c04f         ; counts the frames
sfxtime = $c050         ; frames until the effect ends; 0: none plays
sfxfreq = $c051         ; the frequency value's high byte: our copy
sfxstep = $c052         ; what a frame adds to it

        jsr sfxinit
        lda #0
        sta frame
loop:   jsr wait        ; once per frame
        jsr sfxtick     ; the driver's turn
        inc frame
        lda frame
        and #%00011111  ; 0 in every 32nd frame
        bne loop
        ldx #1          ; effect 1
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
        sta sfxfreq     ; its high byte: keep a copy,
        sta $d401       ; because the SID cannot be read
        lda estep,x
        sta sfxstep     ; what each frame adds
        lda etime,x
        sta sfxtime     ; how many frames the effect plays
        lda ewave,x
        sta $d404       ; the waveform, and the gate on
        rts

; sfxtick: slide the effect's frequency, and end the effect when its
; time is up. Call it once per frame.
; changes: A, the flags
sfxtick:
        lda sfxtime
        beq quiet       ; no effect plays
        clc
        lda sfxfreq
        adc sfxstep     ; the frequency slides
        sta sfxfreq
        sta $d401
count:  dec sfxtime     ; one frame fewer
        bne quiet       ; not over yet
        lda #0
        sta $d404       ; over: the gate off
quiet:  rts

; The effects: one byte per effect in each table.
; Effect 0 is a short steady tone, effect 1 a falling one.
efreq:  .byte $20, $30  ; the frequency value's high byte
ewave:  .byte %00010001, %00100001 ; the waveform, with the gate bit
etime:  .byte 4, 16     ; how many frames it plays
estep:  .byte 0, $fe    ; what a frame adds to the high byte: $FE is -2

        .include "wait.asm"
