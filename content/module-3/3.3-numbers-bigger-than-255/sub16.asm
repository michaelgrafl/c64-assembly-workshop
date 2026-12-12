; 3.3 Take 40 away from the 16-bit number $0518, kept at $FB (low) and $FC (high)
        * = $0810

        lda #$18        ; $0518: the low byte ...
        sta $fb
        lda #$05        ; ... and the high byte
        sta $fc

        sec             ; one sec for the whole number
        lda $fb         ; low bytes first
        sbc #$28        ; 40 is $0028: its low byte is $28
        sta $fb
        lda $fc         ; then the high bytes
        sbc #$00        ; its high byte is $00, minus the borrow
        sta $fc
        rts             ; back to BASIC
