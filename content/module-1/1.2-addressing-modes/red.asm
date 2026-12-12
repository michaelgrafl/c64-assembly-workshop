; 1.2 Make: this should make the background black and the border red.
; The background is black, but so is the border. Find the bug and fix it.
        * = $0810

        lda #$00        ; black
        sta $d021       ; background
        lda $02         ; red
        sta $d020       ; border
        rts             ; back to BASIC
