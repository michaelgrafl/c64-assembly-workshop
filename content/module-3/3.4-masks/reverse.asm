; 3.4 Make: show row 1 of the screen, the line that says
; COMMODORE 64 BASIC V2, in reverse: flip bit 7 of every cell.
        * = $0810

        ldx #0          ; X = column, 0 to 39
        rts             ; back to BASIC
