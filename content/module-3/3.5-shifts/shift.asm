; 3.5 Multiply 21 by 8 with three shifts, then halve the result with one
        * = $0810

        lda #21         ; %00010101
        asl             ; x 2 = 42
        asl             ; x 4 = 84
        asl             ; x 8 = 168, %10101000
        sta $c000
        lsr             ; / 2 = 84
        sta $c001
        rts             ; back to BASIC
