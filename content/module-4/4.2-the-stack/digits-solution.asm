; 4.2 Make: this program should show 3?7 at the top left: 3, a ? for 12, and 7.
; It never comes back to BASIC. Find out why with the Stack tab, and fix it.
        * = $0810

        ldx #0          ; start in column 0
        lda #3
        jsr digit       ; shows 3
        lda #12
        jsr digit       ; 12 is too big for one digit: shows ?
        lda #7
        jsr digit       ; shows 7
        rts             ; back to BASIC

; digit: show A as one digit in row 0, or a ? if A is 10 or more
; in:      A = the number, X = the column
; out:     X = the next column, A as it was
digit:  pha             ; keep A
        cmp #10
        bcs big         ; 10 or more: no digit for that
        ora #$30        ; digit 0 is screen code $30
        sta $0400,x
        inx
        pla             ; A as it came in
        rts
big:    lda #$3f        ; screen code of ?
        sta $0400,x
        inx
        pla             ; A as it came in: every pha needs its pla
        rts
