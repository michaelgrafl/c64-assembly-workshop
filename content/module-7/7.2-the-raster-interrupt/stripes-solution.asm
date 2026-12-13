; 7.2 Make: three stripes. The picture is red from line 51, white
; from line 118 and green from line 184, border and screen alike.
        * = $0810
zone    = $c000         ; which stripe comes next: 0, 1 or 2

        sei
        lda #%01111111
        sta $dc0d       ; CIA 1: no more timer interrupts
        lda $dc0d       ; and forget one that is waiting
        lda #<stripe
        sta $0314       ; the vector
        lda #>stripe
        sta $0315
        lda #0
        sta zone        ; the first interrupt starts stripe 0
        lda lines
        sta $d012       ; at its line
        lda $d011
        and #%01111111
        sta $d011       ; bit 8 of the line: 0
        lda #%00000001
        sta $d01a       ; the VIC-II may interrupt at a raster line
        sta $d019       ; and forget one that is waiting
        cli
        rts             ; back to BASIC: the handler stays

; stripe: runs at the first line of each stripe
stripe: lda #%00000001
        sta $d019       ; tell the VIC-II: seen
        ldx zone
        lda cols,x      ; this stripe's colour
        sta $d020
        sta $d021
        inx             ; the next stripe
        cpx #3
        bne next
        ldx #0          ; after 2 comes 0
next:   stx zone
        lda lines,x
        sta $d012       ; the next interrupt: where it starts
        jmp $ea81       ; pull Y, X and A, and return

lines:  .byte 51, 118, 184      ; where each stripe starts
cols:   .byte 2, 1, 5           ; red, white, green
