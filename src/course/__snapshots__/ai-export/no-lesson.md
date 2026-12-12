I'm learning Commodore 64 6502 assembly with a self-paced course, and I'm stuck. Please act as a tutor: give me hints and ask me questions that lead me to the problem, one step at a time. Don't write the corrected code for me.

My setup: the course assembles my code with its own assembler, which accepts a subset of 64tass syntax, and runs it on an emulated PAL C64: it is started from BASIC with `SYS 49152`, so `rts` returns to BASIC.

## My code

`main.asm`:

```asm
        * = $c000
start:  lda #$02
        sta $d020
        rts
```

## Result

- Assembled OK: 6 bytes at $C000

## Machine state paused at $C005

```
A=$02 X=$00 Y=$00 SP=$F6 PC=$C005 (main.asm line 4: rts)
Flags: N=0 V=0 D=0 I=0 Z=0 C=0
```

## The last 2 instructions executed (oldest first)

```
$C000  lda #$02   A=$02 X=$00 Y=$00 flags=-            ; main.asm line 2
$C002  sta $d020  A=$02 X=$00 Y=$00 flags=-            ; main.asm line 3
```

## My question

<type your question here>
