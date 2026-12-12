; 3.2 Make: divide 100 by 7 by taking 7 away again and again.
; At the end X should hold how many 7s fit into 100,
; and $C000 what is left over.
        * = $0810

        ldx #0          ; no 7s taken away yet
        lda #100        ; what is left: all of it
loop:   sta $c000       ; remember what is left so far
        sec             ; nothing borrowed yet
        sbc #7          ; take one 7 away
        inx             ; count it (inx leaves C alone)
        bcs loop        ; no borrow: that 7 fitted, go on
        dex             ; the last 7 did not fit: take it off the count
        rts             ; back to BASIC
