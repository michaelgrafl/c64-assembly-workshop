; 7.1 Modify: the border changes once a second, not 60 times.
        * = $0810
ticks   = $c000         ; interrupts since the last change, 0 to 59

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
        lda ticks
        cmp #60
        bne done        ; not a second yet
        lda #0
        sta ticks       ; start counting again
        inc $d020       ; the next border colour
done:   jmp $ea31       ; go on with the KERNAL's handler
