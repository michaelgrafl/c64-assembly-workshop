; score.asm: the points and the status line's numbers.

; points: add the points for a brick on row `row` to the score:
; 50 for row 5 down to 10 for row 9
; changes: A, X, Y, the flags, $02
points: ldx row
        sed             ; decimal mode for the add
        clc
        lda score
        adc worth-5,x   ; rows 5 to 9 are the table's bytes 0 to 4
        sta score
        lda score+1
        adc #0          ; the carry goes on
        sta score+1
        lda score+2
        adc #0
        sta score+2
        cld             ; decimal mode off

; showscore: the score's six digits on row 24 from column 7, white
; changes: A, X, Y, the flags, $02
showscore:
        lda #1          ; white
        sta $02
        ldx #7
        ldy #24
        lda score+2     ; the highest two digits first
        jsr digits
        lda score+1
        jsr digits
        lda score
        jsr digits
        rts

; digits: write a byte's two decimal digits at column X, row Y
; out:     X = 2 columns on
; changes: A, the flags
digits: pha
        lsr
        lsr
        lsr
        lsr             ; the upper digit
        ora #$30        ; its screen code
        jsr plot
        inx
        pla
        and #%00001111  ; the lower digit
        ora #$30
        jsr plot
        inx
        rts

; showlives: the number of balls on row 24, column 23, white
; changes: A, X, Y, the flags, $02
showlives:
        lda #1          ; white
        sta $02
        lda lives
        ora #$30        ; the digit's screen code
        ldx #23
        ldy #24
        jsr plot
        rts

; showlevel: the level's last digit on row 24, column 36, white
; changes: A, X, Y, the flags, $02
showlevel:
        lda #1          ; white
        sta $02
        lda level
        and #%00001111
        ora #$30        ; the digit's screen code
        ldx #36
        ldy #24
        jsr plot
        rts

; The points for a brick on rows 5 to 9, as decimal digits.
worth:  .byte $50, $40, $30, $20, $10
