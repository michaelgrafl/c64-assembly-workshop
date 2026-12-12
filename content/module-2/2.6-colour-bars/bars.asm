; 2.6 Make: five colour bars, five rows each, filling the whole screen:
; red, orange, yellow, green and light blue from top to bottom
        * = $0810

        ldx #0          ; X = cell number, 0 to 199
loop:   lda #$a0        ; reversed space: a solid block
        sta $0400,x     ; rows 0-4 of the screen
        lda #$02        ; red
        sta $d800,x     ; rows 0-4 of colour RAM
        inx             ; next cell
        cpx #200        ; 200 cells = 5 rows done?
        bne loop        ; no: go round again
        rts             ; back to BASIC
