; 2.4 Modify: fill the left half of the top row
        * = $0810

start:  ldx #20         ; 20 cells to go
loop:   lda #$51        ; screen code for a ball
        sta $03ff,x     ; X = 20 ... 1 stores at $0413 ... $0400
        dex             ; one fewer to go; Z is set when X reaches 0
        bne loop        ; not 0 yet: go round again
        rts             ; back to BASIC
