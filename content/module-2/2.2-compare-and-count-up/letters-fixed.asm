; 2.2 Make: this should show the letters A to Z in the top left cell,
; one after another, ending on Z. It ends on Y. Find the bug and fix it.
        * = $0810

        ldy #$01        ; screen code of A
loop:   sty $0400       ; show it in row 0, column 0
        iny             ; next letter
        cpy #$1b        ; $1B comes right after Z ($1A)
        bcc loop        ; Y < $1B: go round again
        rts             ; back to BASIC
