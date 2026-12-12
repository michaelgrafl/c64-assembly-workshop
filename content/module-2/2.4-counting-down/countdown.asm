; 2.4 Fill the top row, counting down
        * = $0810

start:  ldx #40         ; 40 cells to go
loop:   lda #$51        ; screen code for a ball
        sta $03ff,x     ; X = 40 ... 1 stores at $0427 ... $0400
        dex             ; one fewer to go; Z is set when X reaches 0
        bne loop        ; not 0 yet: go round again
        rts             ; back to BASIC
