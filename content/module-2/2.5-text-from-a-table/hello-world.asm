; 2.5 Copy a message from a table to the screen
        * = $0810
        .enc "screen"   ; text below becomes screen codes

        ldy #0          ; Y = position in the message
loop:   lda msg,y       ; the character at msg + Y
        sta $0400,y     ; to row 0, column Y
        iny             ; next position
        cpy #12         ; all 12 characters copied?
        bne loop        ; no: go round again
        rts             ; back to BASIC

msg:    .text "hello, world" ; 12 bytes of data, never run as code
