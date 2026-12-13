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
        sei             ; no interrupt while the vector changes
        lda #<tick
        sta $0314
        lda #>tick
        sta $0315
        cli
        rts

; tick: runs at every interrupt, about 60 times a second
tick:   lda left
        beq show        ; at 0: nothing more to count
        inc ticks
        lda ticks
        cmp #60
        bne show        ; not a second yet
        lda #0
        sta ticks
        dec left        ; one step down
        bne show
        lda #2
        sta $d020       ; 0: the border turns red
show:   lda left
        clc
        adc #$30        ; the digit's screen code
        sta $0427       ; row 0, column 39
        lda #1
        sta $d827       ; white
        jmp $ea31       ; go on with the KERNAL's handler
