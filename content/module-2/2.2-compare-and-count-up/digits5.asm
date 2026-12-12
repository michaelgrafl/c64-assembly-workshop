; 2.2 Show the digits 0 to 5 in the top left cell, one after another
        * = $0810

        ldx #$30        ; screen code of the digit 0
loop:   stx $0400       ; show it in row 0, column 0
        inx             ; next screen code
        cpx #$36        ; $36 comes right after the 5 ($35)
        bcc loop        ; X < $36: go round again
        rts             ; back to BASIC
