; main.asm: the program starts here
        .include "names.asm"
        * = $0810

start:  jsr paint       ; paint is in colours.asm
        rts

        .include "colours.asm"
