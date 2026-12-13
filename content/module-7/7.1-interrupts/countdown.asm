; 7.1 Make: a countdown in the top right corner of the screen, 3 2 1 0,
; one step a second, counted by the interrupt while BASIC goes on.
; At 0 the border turns red and the countdown stops.
        * = $0810
ticks   = $c000         ; interrupts since the last step, 0 to 59
left    = $c001         ; what the countdown shows, 3 to 0

        lda #0
        sta ticks
        lda #3
        sta left
        ; your code: point the vector at tick

        rts

; tick: runs at every interrupt, about 60 times a second
tick:
        ; your code: when left is not 0, count the interrupts;
        ; after 60 of them take 1 from left, and at 0 make the
        ; border red. Always show the digit at $0427, in white.

        jmp $ea31       ; go on with the KERNAL's handler
