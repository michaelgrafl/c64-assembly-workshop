; 7.3 Make, the module project: the panel counts the ball's bounces.
        * = $0810
ballx   = $c010         ; the ball's X, its low 8 bits
ballxh  = $c011         ; the ball's X, bit 8
bally   = $c012         ; the ball's Y
dx      = $c013         ; X velocity, pixels per frame: low byte
dxh     = $c014         ; X velocity: high byte
dy      = $c015         ; Y velocity, pixels per frame
hits    = $c020         ; bounces so far, in decimal: $00 to $99

        sei             ; no interrupt during the setup
        lda #%01111111
        sta $dc0d       ; CIA 1: no more timer interrupts
        lda $dc0d       ; and forget one that is waiting
        jsr court       ; the walls, from row 3 down
        ldx #9          ; the panel's text, white, on row 1
text:   lda words,x
        sta $0429,x     ; from column 1
        lda #1
        sta $d829,x
        dex
        cpx #$ff
        bne text
        lda #$80        ; the ball's picture at $2000
        sta $07f8
        lda #1          ; white
        sta $d027
        lda #176
        sta ballx
        lda #0
        sta ballxh      ; X 176
        lda #150
        sta bally       ; Y 150
        lda #4
        sta dx
        lda #0
        sta dxh         ; dx = +4
        lda #4
        sta dy          ; dy = +4
        lda #0
        sta hits
        jsr showball
        lda #%00000001
        sta $d015       ; sprite 0 on
        lda #<frame
        sta $0314       ; the vector
        lda #>frame
        sta $0315
        lda #251
        sta $d012       ; the first interrupt: line 251
        lda $d011
        and #%01111111
        sta $d011       ; bit 8 of the line: 0
        lda #%00000001
        sta $d01a       ; the VIC-II may interrupt at a raster line
        sta $d019       ; and forget one that is waiting
        cli
stay:   jmp stay        ; the interrupts do the rest

; frame: the handler of both raster interrupts
frame:  lda #%00000001
        sta $d019       ; tell the VIC-II: seen
        lda $d012       ; which line is this?
        cmp #200
        bcs bottom      ; 200 or more: the interrupt at line 251
        lda #6          ; line 74: blue from here on, the playfield
        sta $d021
        lda #251
        sta $d012       ; the next interrupt: line 251
        jmp $ea81       ; pull Y, X and A, and return
bottom: lda #0          ; line 251: black, for the panel in the next frame
        sta $d021
        lda #74
        sta $d012       ; the next interrupt: line 74
        jsr tick        ; the game, once per frame
        jmp $ea81

; tick: one frame of the game
; changes: A, the flags
tick:   jsr showball    ; the sprite where the ball is
        jsr moveball    ; add the velocity
        jsr bouncex     ; turn round at the side walls
        jsr bouncey     ; and at the top and bottom walls
        jsr showhits    ; the bounces in the panel
        rts

; showball: put sprite 0 where the ball is
; changes: A, the flags
showball:
        lda ballx
        sta $d000       ; X, its low 8 bits
        lda ballxh
        sta $d010       ; bit 0: bit 8 of sprite 0's X
        lda bally
        sta $d001
        rts

; moveball: add the velocity to the position
; changes: A, the flags
moveball:
        clc             ; X = X + dx, 16 bits
        lda ballx
        adc dx
        sta ballx
        lda ballxh
        adc dxh
        sta ballxh
        clc             ; Y = Y + dy
        lda bally
        adc dy
        sta bally
        rts

; bouncex: turn round at the side walls, X 32 and X 328
; changes: A, the flags
bouncex:
        lda ballxh
        bne right       ; X 256 or more: test the right wall
        lda ballx
        cmp #33
        bcc turnx       ; X 32 or less: the left wall
        rts
right:  lda ballx
        cmp #72         ; 256 + 72 = 328
        bcs turnx       ; X 328 or more: the right wall
        rts
turnx:  sec             ; dx = 0 - dx, 16 bits
        lda #0
        sbc dx
        sta dx
        lda #0
        sbc dxh
        sta dxh
        jsr count       ; a bounce
        rts

; bouncey: turn round at the top and bottom walls, Y 82 and Y 234
; changes: A, the flags
bouncey:
        lda bally
        cmp #234
        bcs turny       ; Y 234 or more: the bottom wall
        cmp #83
        bcs yok         ; Y 83 or more: inside
turny:  sec             ; dy = 0 - dy
        lda #0
        sbc dy
        sta dy
        jsr count       ; a bounce
yok:    rts

; count: one more bounce, in decimal
; changes: A, the flags
count:  sed             ; decimal mode: after 09 comes 10
        clc
        lda hits
        adc #1
        sta hits
        cld
        rts

; showhits: hits as two digits on row 1, columns 9 and 10
; changes: A, the flags
showhits:
        lda hits
        lsr
        lsr
        lsr
        lsr             ; the tens
        ora #$30        ; as a digit
        sta $0431
        lda hits
        and #%00001111  ; the ones
        ora #$30
        sta $0432
        rts

; the panel's text: BOUNCES and two digits, in screen codes
words:  .byte 2, 15, 21, 14, 3, 5, 19, $20, $20, $20

        .include "plot.asm"
        .include "court.asm"

        * = $2000       ; the ball's picture: pointer $80
; sprite "ball", hires: 1 = sprite colour, 0 = transparent
; 21 rows of 3 bytes and 1 byte to make 64. Its address must be a multiple of 64.
ball:
        .byte %00111100, %00000000, %00000000
        .byte %01111110, %00000000, %00000000
        .byte %11111111, %00000000, %00000000
        .byte %11111111, %00000000, %00000000
        .byte %11111111, %00000000, %00000000
        .byte %11111111, %00000000, %00000000
        .byte %01111110, %00000000, %00000000
        .byte %00111100, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte %00000000, %00000000, %00000000
        .byte 0           ; padding: 64th byte
