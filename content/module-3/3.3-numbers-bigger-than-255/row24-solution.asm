; 3.3 Make: work out the address of row 24, the bottom row of the screen,
; by adding 40 to $0400 24 times. Leave it at $FB (low) and $FC (high).
        * = $0810

        lda #$00        ; $0400, where row 0 starts
        sta $fb
        lda #$04
        sta $fc

        ldx #24         ; 24 rows to go
loop:   clc             ; add 40 to the 16-bit number
        lda $fb         ; low byte first
        adc #40
        sta $fb
        lda $fc         ; then the high byte, with the carry
        adc #0
        sta $fc
        dex             ; one row fewer to go
        bne loop
        rts             ; back to BASIC
