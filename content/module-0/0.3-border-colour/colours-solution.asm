; 0.3 Make: black border, white background
        * = $0810

        lda #$00        ; colour 0: black
        sta $d020       ; border
        lda #$01        ; colour 1: white
        sta $d021       ; background
        rts             ; back to BASIC
