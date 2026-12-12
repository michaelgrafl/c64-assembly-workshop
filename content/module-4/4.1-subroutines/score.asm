; 4.1 Show the score 010235 at the top left with three calls of print
        * = $0810

        ldx #0          ; start in column 0
        lda #$01        ; the highest two digits
        jsr print
        lda #$02        ; the middle two
        jsr print
        lda #$35        ; the lowest two
        jsr print
        rts             ; back to BASIC

; print: show a BCD byte as two digits in row 0
; in:      A = the byte, X = the column
; out:     X = the column after the two digits
; changes: A, $FB
print:  sta $fb         ; keep the byte
        lsr             ; the high digit: move the high nibble down
        lsr
        lsr
        lsr
        ora #$30        ; digit 0 is screen code $30
        sta $0400,x
        inx
        lda $fb         ; the byte again
        and #$0f        ; the low digit
        ora #$30
        sta $0400,x
        inx
        rts             ; back to the line after the jsr
