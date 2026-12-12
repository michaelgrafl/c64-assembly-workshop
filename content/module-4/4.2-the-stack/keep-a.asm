; 4.2 print gives A back as it was, so one lda is enough for two calls
        * = $0810

        ldx #0          ; start in column 0
        lda #$19        ; the two digits
        jsr print       ; show them ...
        jsr print       ; ... and again: A still holds $19
        rts             ; back to BASIC

; print: show a BCD byte as two digits in row 0
; in:      A = the byte, X = the column
; out:     X = the column after the two digits, A as it was
print:  pha             ; keep the byte on the stack
        lsr             ; the high digit: move the high nibble down
        lsr
        lsr
        lsr
        ora #$30        ; digit 0 is screen code $30
        sta $0400,x
        inx
        pla             ; the byte again, off the stack
        pha             ; and keep it once more, for the end
        and #$0f        ; the low digit
        ora #$30
        sta $0400,x
        inx
        pla             ; A as it came in
        rts             ; back to the line after the jsr
