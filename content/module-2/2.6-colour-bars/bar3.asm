; 2.6 A red bar across the top three rows
        * = $0810

        ldx #0          ; X = cell number, 0 to 119
loop:   lda #$a0        ; reversed space: a solid block
        sta $0400,x     ; rows 0-2 of the screen
        lda #$02        ; red
        sta $d800,x     ; rows 0-2 of colour RAM
        inx             ; next cell
        cpx #120        ; 120 cells = 3 rows done?
        bne loop        ; no: go round again
        rts             ; back to BASIC
