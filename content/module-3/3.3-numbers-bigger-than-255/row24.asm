; 3.3 Make: work out the address of row 24, the bottom row of the screen,
; by adding 40 to $0400 24 times. Leave it at $FB (low) and $FC (high).
        * = $0810

        lda #$00        ; $0400, where row 0 starts
        sta $fb
        lda #$04
        sta $fc

        ldx #24         ; 24 rows to go
        rts             ; back to BASIC
