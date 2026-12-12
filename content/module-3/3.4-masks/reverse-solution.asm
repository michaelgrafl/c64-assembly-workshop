; 3.4 Make: show row 1 of the screen, the line that says
; COMMODORE 64 BASIC V2, in reverse: flip bit 7 of every cell.
        * = $0810

        ldx #0          ; X = column, 0 to 39
loop:   lda $0428,x     ; the cell in row 1
        eor #$80        ; flip bit 7: normal becomes reversed
        sta $0428,x
        inx             ; next column
        cpx #40
        bne loop
        rts             ; back to BASIC
