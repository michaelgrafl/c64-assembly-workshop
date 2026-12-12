; 4.1 Make: write the subroutine hline. The main program is finished.
        * = $0810

        lda #$51        ; a ball
        ldx #2          ; from column 2
        ldy #5          ; 5 cells
        jsr hline       ; balls in columns 2 to 6
        lda #$a0        ; a solid block
        ldx #20         ; from column 20
        ldy #10         ; 10 cells
        jsr hline       ; blocks in columns 20 to 29
        rts             ; back to BASIC

; hline: draw a line of one character in row 0
; in:      A = the screen code, X = the first column, Y = how many cells (1 or more)
; changes: X, Y
hline:  rts             ; write the subroutine here
