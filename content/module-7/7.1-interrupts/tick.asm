; 7.1 Run: hook the KERNAL's interrupt. The handler counts in ticks
; and changes the border colour, then goes on to the KERNAL's own.
        * = $0810
ticks   = $c000         ; how often the handler has run

        lda #0
        sta ticks
        sei             ; no interrupt while the vector changes
        lda #<tick
        sta $0314       ; the vector: the handler's address, low byte
        lda #>tick
        sta $0315       ; and high byte
        cli             ; interrupts on again
        rts             ; back to BASIC: the handler stays

; tick: runs at every interrupt, about 60 times a second
tick:   inc ticks
        inc $d020       ; the next border colour
        jmp $ea31       ; go on with the KERNAL's handler
