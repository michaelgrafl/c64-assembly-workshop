; sound.asm: the sound effects driver of lesson 9.3.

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
        dec sfxtime     ; one frame fewer
        bne quiet       ; not over yet
        lda #0
        sta $d404       ; over: the gate off
quiet:  rts

; bounced: play the bounce when the carry flag says "hit"
; changes: A, X, the flags
bounced:
        bcc nohit       ; carry clear: nothing was hit
        ldx #0          ; effect 0: the ball bounces
        jsr sfx
nohit:  rts

; The effects: one byte per effect in each table.
; Effect 0: the ball bounces. Effect 1: a brick breaks.
; Effect 2: the ball is lost.
efreq:  .byte $20, $28, $18 ; the frequency value's high byte
ewave:  .byte %00010001, %10000001, %00100001 ; waveform and gate bit
etime:  .byte 3, 6, 20  ; how many frames it plays
estep:  .byte 0, $fc, $ff ; what a frame adds to the high byte
