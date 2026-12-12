; 2.5 Make: copy the message to row 1, which starts at $0428.
; Stop at the 0 byte instead of counting the characters.
        * = $0810
        .enc "screen"

        ldy #0          ; Y = position in the message
loop:   lda msg,y       ; next character; Z is set if it is the 0 byte
        beq done        ; the end marker: stop
        sta $0428,y     ; to row 1, column Y
        iny             ; next position
        bne loop        ; Y is never 0 here, so this always jumps back
done:   rts             ; back to BASIC

msg:    .text "no counting needed"
        .byte 0         ; marks the end of the message
