; 3.5 Make: work out the address of row 17 with shifts, not a loop:
; row x 40 = row x 32 + row x 8, then add $0400.
; Leave it at $FB (low) and $FC (high). $FD is free for a step in between.
        * = $0810

        lda #17         ; the row
        rts             ; back to BASIC
