; main.asm: the program starts here
        .include "names.asm"
        * = $0810

        sei             ; no KERNAL interrupt: it could make the loop miss its line
        lda #2          ; red
        sta BORDER
        lda #18
        sta pos
frame   lda RASTER      ; wait for raster line 250, once per frame
        cmp #250
        bne frame
        jsr move
        jsr draw
leave   lda RASTER      ; wait until line 250 is over
        cmp #250
        beq leave
        jmp frame

        .include "paddle.asm"
