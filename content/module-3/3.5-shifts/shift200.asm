; 3.5 Multiply 25 by 8 with three shifts, then halve the result with one
        * = $0810

        lda #25         ; %00011001
        asl             ; x 2 = 50
        asl             ; x 4 = 100
        asl             ; x 8 = 200, %11001000
        sta $c000
        lsr             ; / 2 = 100
        sta $c001
        rts             ; back to BASIC
