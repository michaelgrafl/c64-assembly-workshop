; bricks.asm: the wall. A brick is 4 cells: screen codes $40, $41, $41,
; $42. There are 8 in a row, from column 4, on rows 5 to 9.

; wall: draw the bricks of the level's table, and count them in left
; changes: A, X, Y, the flags, $02, bnum, bcol, brow
wall:   lda #0
        sta bnum        ; start with the table's first byte
        sta left        ; no brick counted yet
        lda #5
        sta brow        ; the first row of bricks: row 5
wrow:   lda #4
        sta bcol        ; a row's first brick: column 4
wone:   ldx bnum
        lda level
        and #%00000001  ; odd levels have the first wall,
        beq weven       ; even ones the second
        lda level1,x    ; this brick's byte
        jmp wboth
weven:  lda level2,x
wboth:  cmp #0
        beq wskip       ; 0: no brick here
        sta $02         ; its colour
        jsr brick
        inc left        ; one more brick
wskip:  inc bnum        ; the next byte of the table
        clc
        lda bcol
        adc #4          ; the next brick: 4 columns on
        sta bcol
        cmp #36
        bne wone        ; 8 bricks per row, columns 4 to 35
        inc brow
        lda brow
        cmp #10
        bne wrow        ; 5 rows: rows 5 to 9
        rts

; brick: draw one brick, 4 cells from column bcol on row brow
; in:      bcol, brow, $02 = the colour
; changes: A, X, Y, the flags
brick:  ldx bcol
        ldy brow
        lda #$40        ; its left end
        jsr plot
        inx
        lda #$41        ; two middles
        jsr plot
        inx
        jsr plot
        inx
        lda #$42        ; its right end
        jsr plot
        rts

; hitbrick: if the cell ahead of the ball is a brick, take the brick
; away and turn the ball round.
; out:     carry set = a brick was hit, carry clear = none was
; changes: A, X, Y, the flags, $02, $FB, $FC, col, row
hitbrick:
        jsr ahead       ; which cell does the ball fly into?
        jsr look        ; and what is in it?
        cmp #$40
        bcc hbno        ; less than $40: not a brick
        cmp #$43
        bcs hbno        ; $43 or more: not a brick
        jsr smash       ; $40, $41 or $42: a brick
        jsr turny       ; turn round: dy = 0 - dy
        jsr points      ; the brick's points
        lda left
        bne hbyes       ; there are bricks left
        jsr nextlevel
hbyes:  sec             ; a brick
        rts
hbno:   clc             ; no brick
        rts

; smash: take away the brick in the cell col, row
; changes: A, X, Y, the flags
smash:  lda col
        and #%11111100  ; the brick's first column: 4, 8, 12, ...
        tax
        ldy row
        lda #$20        ; a space
        jsr plot        ; rub out its 4 cells
        inx
        jsr plot
        inx
        jsr plot
        inx
        jsr plot
        dec left        ; one brick fewer
        rts

; nextlevel: the wall is empty. Count the level up, draw its wall, and
; put the ball back on the paddle.
; changes: A, X, Y, the flags, $02, bnum, bcol, brow
nextlevel:
        sed             ; decimal: level 10 is $10
        clc
        lda level
        adc #1
        sta level
        cld
        jsr wall
        jsr showlevel
        lda #0
        sta state       ; the ball waits on the paddle
        rts

; The walls: one byte per brick, row by row, 8 bricks per row.
; 0 = no brick, anything else = the brick's colour.
level1: .byte 2, 2, 2, 2, 2, 2, 2, 2    ; row 5: red
        .byte 8, 8, 8, 8, 8, 8, 8, 8    ; row 6: orange
        .byte 7, 7, 7, 7, 7, 7, 7, 7    ; row 7: yellow
        .byte 5, 5, 5, 5, 5, 5, 5, 5    ; row 8: green
        .byte 3, 3, 3, 3, 3, 3, 3, 3    ; row 9: cyan
level2: .byte 2, 2, 2, 2, 2, 2, 2, 2    ; row 5: red
        .byte 8, 0, 8, 0, 8, 0, 8, 0    ; row 6: orange, every other
        .byte 7, 7, 7, 7, 7, 7, 7, 7    ; row 7: yellow
        .byte 0, 5, 0, 5, 0, 5, 0, 5    ; row 8: green, the others
        .byte 3, 3, 3, 3, 3, 3, 3, 3    ; row 9: cyan
