; 2.5 Make: copy the message to row 1, which starts at $0428.
; Stop at the 0 byte instead of counting the characters.
        * = $0810
        .enc "screen"

        rts             ; back to BASIC: put your loop above this line

msg:    .text "no counting needed"
        .byte 0         ; marks the end of the message
