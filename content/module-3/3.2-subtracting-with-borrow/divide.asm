; 3.2 Make: divide 100 by 7 by taking 7 away again and again.
; At the end X should hold how many 7s fit into 100,
; and $C000 what is left over.
        * = $0810

        ldx #0          ; no 7s taken away yet
        lda #100        ; what is left: all of it
        sta $c000
        sec             ; nothing borrowed yet
        sbc #7          ; take one 7 away ... and then?
        rts             ; back to BASIC
