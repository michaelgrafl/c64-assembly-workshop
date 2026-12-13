; 7.2 Run: the VIC-II interrupts at raster line 100 and at line 180.
; The handler makes the picture red between the two lines.
        * = $0810
        sei
        lda #%01111111
        sta $dc0d       ; CIA 1: no more timer interrupts
        lda $dc0d       ; and forget one that is waiting
        lda #<split
        sta $0314       ; the vector
        lda #>split
        sta $0315
        lda #100
        sta $d012       ; interrupt at line 100 (its low 8 bits)
        lda $d011
        and #%01111111
        sta $d011       ; bit 8 of the line: 0
        lda #%00000001
        sta $d01a       ; the VIC-II may interrupt at a raster line
        sta $d019       ; and forget one that is waiting
        cli
        rts             ; back to BASIC: the handler stays

; split: runs at line 100 and at line 180
split:  lda #%00000001
        sta $d019       ; tell the VIC-II: seen
        lda $d012       ; which line is this?
        cmp #140
        bcs lower       ; 140 or more: the interrupt at line 180
        lda #2          ; line 100: red from here on
        sta $d020
        sta $d021
        lda #180
        sta $d012       ; the next interrupt: line 180
        jmp $ea81       ; pull Y, X and A, and return
lower:  lda #14         ; line 180: light blue border
        sta $d020
        lda #6          ; and blue screen from here on
        sta $d021
        lda #100
        sta $d012       ; the next interrupt: line 100
        jmp $ea31       ; once a frame: the KERNAL's handler
