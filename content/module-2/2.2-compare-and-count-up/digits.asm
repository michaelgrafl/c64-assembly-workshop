; 2.2 Show the digits 0 to 9 in the top left cell, one after another
        * = $0810

        ldx #$30        ; screen code of the digit 0
loop:   stx $0400       ; show it in row 0, column 0
        inx             ; next screen code
        cpx #$3a        ; $3A comes right after the 9 ($39)
        bcc loop        ; X < $3A: go round again
        rts             ; back to BASIC
