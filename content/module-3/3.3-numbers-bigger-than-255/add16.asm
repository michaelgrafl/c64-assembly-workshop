; 3.3 Add 40 to the 16-bit number $04F0, kept at $FB (low) and $FC (high)
        * = $0810

        lda #$f0        ; $04F0: the low byte ...
        sta $fb
        lda #$04        ; ... and the high byte
        sta $fc

        clc             ; one clc for the whole number
        lda $fb         ; low bytes first
        adc #$28        ; 40 is $0028: its low byte is $28
        sta $fb
        lda $fc         ; then the high bytes
        adc #$00        ; its high byte is $00, plus the carry
        sta $fc
        rts             ; back to BASIC
