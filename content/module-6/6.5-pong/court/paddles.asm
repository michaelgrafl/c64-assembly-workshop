; paddles.asm: the two paddles, sprites 1 and 2.

; showpads: put sprites 1 and 2 where the paddles are
; changes: A, the flags
showpads:
        lda pady1
        sta $d003       ; sprite 1's Y
        lda pady2
        sta $d005       ; sprite 2's Y
        rts
