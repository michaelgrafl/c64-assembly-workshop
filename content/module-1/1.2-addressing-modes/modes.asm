; 1.2 Keep a number in zero page and load it back
        * = $0810

        lda #$05        ; immediate: A = the number $05
        sta $fb         ; zero page: store A at $00FB
        lda #$00        ; immediate: A = the number $00
        lda $fb         ; zero page: A = the byte at $00FB
        sta $d020       ; absolute: border = A
        rts             ; back to BASIC
