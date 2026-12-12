; 2.6 Make: five colour bars, five rows each, filling the whole screen:
; red, orange, yellow, green and light blue from top to bottom
        * = $0810

        ldx #0          ; X = cell number within a bar, 0 to 199
loop:   lda #$a0        ; reversed space: a solid block
        sta $0400,x     ; rows 0-4
        sta $04c8,x     ; rows 5-9:   $0400 + 200
        sta $0590,x     ; rows 10-14: $0400 + 400
        sta $0658,x     ; rows 15-19: $0400 + 600
        sta $0720,x     ; rows 20-24: $0400 + 800

        lda #$02        ; red
        sta $d800,x
        lda #$08        ; orange
        sta $d8c8,x
        lda #$07        ; yellow
        sta $d990,x
        lda #$05        ; green
        sta $da58,x
        lda #$0e        ; light blue
        sta $db20,x

        inx             ; next cell
        cpx #200        ; 200 cells = 5 rows done?
        bne loop        ; no: go round again
        rts             ; back to BASIC
