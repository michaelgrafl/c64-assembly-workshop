; 4.2 print from lesson 4.1, keeping the byte on the stack instead of in $FB
        * = $0810

        ldx #0          ; start in column 0
        lda #$19        ; the first two digits
        jsr print       ; show them; X goes up by 2
        lda #$85        ; the next two digits
        jsr print       ; show them too
        rts             ; back to BASIC

; print: show a BCD byte as two digits in row 0
; in:      A = the byte, X = the column
; out:     X = the column after the two digits
; changes: A
print:  pha             ; keep the byte on the stack
        lsr             ; the high digit: move the high nibble down
        lsr
        lsr
        lsr
        ora #$30        ; digit 0 is screen code $30
        sta $0400,x
        inx
        pla             ; the byte again, off the stack
        and #$0f        ; the low digit
        ora #$30
        sta $0400,x
        inx
        rts             ; back to the line after the jsr
