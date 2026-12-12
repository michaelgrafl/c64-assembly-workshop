; 3.1 Make: add 3 to the counter at $FB and 2 to the counter at $FC.
; Afterwards $FB should hold $01 and $FC $12, but $FC comes out as $13.
; Find the bug and fix it.
        * = $0810

        lda #$fe        ; the first counter starts at $FE
        sta $fb
        lda #$10        ; the second at $10
        sta $fc

        lda $fb         ; first counter + 3
        clc
        adc #3
        sta $fb

        lda $fc         ; second counter + 2
        clc             ; the add above left C set: clear it
        adc #2
        sta $fc
        rts             ; back to BASIC
