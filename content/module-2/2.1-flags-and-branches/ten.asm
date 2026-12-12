; 2.1 Add 10 to the top left cell, counting down with X
        * = $0810

        ldx #10         ; 10 passes to go
loop:   inc $0400       ; add 1 to the screen code in row 0, column 0
        dex             ; one pass fewer; Z is set when X becomes 0
        bne loop        ; Z clear: go round again
        rts             ; X is 0: back to BASIC
