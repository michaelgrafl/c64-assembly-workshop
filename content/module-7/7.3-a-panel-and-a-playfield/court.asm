; court.asm: the playfield under a panel, to .include together with
; plot.asm. This file is read-only.

; court: clear the screen and draw walls of light grey solid blocks:
; rows 3 and 24, and columns 0 and 39 between them. Rows 0 to 2 stay
; empty for the panel.
; changes: A, X, Y, the flags, $02 (left at 15, light grey)
court:  jsr clear       ; an empty screen
        lda #15         ; light grey
        sta $02
        lda #$a0        ; a solid block
        ldx #0          ; the top and bottom walls: X from 0 to 39
ctop:   ldy #3
        jsr plot        ; row 3, column X
        ldy #24
        jsr plot        ; row 24, column X
        inx
        cpx #40
        bne ctop
        ldy #4          ; the sides: Y from 4 to 23
cside:  ldx #0
        jsr plot        ; row Y, column 0
        ldx #39
        jsr plot        ; row Y, column 39
        iny
        cpy #24
        bne cside
        rts
