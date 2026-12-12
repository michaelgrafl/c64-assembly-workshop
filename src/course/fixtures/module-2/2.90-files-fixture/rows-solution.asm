; rows.asm: the program starts here
        .include "names.asm"
        * = $0810

start:  jsr fill        ; fill is in fill.asm
        rts

        .include "fill.asm"
