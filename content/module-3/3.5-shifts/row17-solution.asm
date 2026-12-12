; 3.5 Make: work out the address of row 17 with shifts, not a loop:
; row x 40 = row x 32 + row x 8, then add $0400.
; Leave it at $FB (low) and $FC (high). $FD is free for a step in between.
        * = $0810

        lda #17         ; the row
        asl             ; x 2
        asl             ; x 4
        asl             ; x 8 = 136: still fits in a byte
        sta $fd         ; keep row x 8 for later
        sta $fb         ; and start a 16-bit number with it
        lda #0
        sta $fc
        asl $fb         ; x 16: shift the 16-bit number left,
        rol $fc         ; the bit that falls out of the low byte goes into the high byte
        asl $fb         ; x 32
        rol $fc
        clc             ; add row x 8
        lda $fb
        adc $fd
        sta $fb
        lda $fc
        adc #$04        ; and $0400, with the carry
        sta $fc
        rts             ; back to BASIC
