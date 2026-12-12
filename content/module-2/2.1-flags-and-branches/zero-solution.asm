; 2.1 Make: turn the space in row 0, column 1 into the digit 0,
; with a loop that counts down with Y
        * = $0810

        ldy #16         ; space is $20, digit 0 is $30: 16 steps
loop:   inc $0401       ; row 0, column 1
        dey             ; one step fewer; Z is set when Y becomes 0
        bne loop        ; Z clear: go round again
        rts             ; back to BASIC
