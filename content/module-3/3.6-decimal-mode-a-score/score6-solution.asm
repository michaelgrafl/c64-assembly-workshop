; 3.6 Make, the module project: a 6-digit score.
; The score is 3 BCD bytes: $FB holds the lowest two digits, $FC the middle
; two and $FD the highest two. It starts at 009985.
; Add 250 points, then show all six digits at the top left of the screen.
        * = $0810

        lda #$85        ; score 009985: the lowest two digits ...
        sta $fb
        lda #$99        ; ... the middle two ...
        sta $fc
        lda #$00        ; ... and the highest two
        sta $fd

        sed             ; decimal mode for the add
        clc
        lda $fb         ; 250 points are 00 02 50: lowest digits first
        adc #$50
        sta $fb
        lda $fc
        adc #$02
        sta $fc
        lda $fd
        adc #$00        ; nothing to add here but the carry
        sta $fd
        cld             ; decimal mode off

        ldy #0          ; Y = column on the screen
        ldx #3          ; X = which byte: $FA + 3 is $FD, the highest digits
print:  lda $fa,x       ; two digits
        lsr             ; the high digit
        lsr
        lsr
        lsr
        ora #$30
        sta $0400,y
        iny
        lda $fa,x       ; the same two digits again
        and #$0f        ; the low digit
        ora #$30
        sta $0400,y
        iny
        dex             ; next byte down: $FC, then $FB
        bne print
        rts             ; back to BASIC
