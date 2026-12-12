---
title: The stack
introduces:
  instructions: [pha, pla, php, plp]
  addresses: [$0100]

predictions:
  - id: high
    question: What is in `$01F6` when the program returns?
    answer: $08
    measure: { kind: memory, address: $01f6 }
    explain: >-
      Each `jsr print` pushes the high byte of its return address first, into `$01F6`. Both calls
      are in page `$08`, so both push `$08`. Pulling a byte does not wipe it: it stays in memory,
      and only SP moves.
  - id: low
    question: >-
      The second `jsr print` (line 8) takes up `$0819`, `$081A` and `$081B`. What is in `$01F5`
      when the program returns?
    answer: $1B
    measure: { kind: memory, address: $01f5 }
    explain: >-
      `jsr` pushes the address of its own last byte, `$081B`: `$08` first, then `$1B` into the next
      cell down, `$01F5`. `rts` adds 1 and goes on at `$081C`, line 9.
  - id: pushed
    question: What is in `$01F4` when the program returns?
    answer: $85
    measure: { kind: memory, address: $01f4 }
    explain: >-
      Inside `print`, `pha` pushes A into the next free cell, `$01F4`. The second call left `$85`
      there.

exercises:
  run:
    starter: stack.asm
    checks:
      - id: shown
        title: The top left corner shows 1985
        kind: text
        at: $0400
        equals: '1985'
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0404-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1

  modify:
    solution: keep-a.asm
    checks:
      - id: shown
        title: The top left corner shows 1919
        kind: text
        at: $0400
        equals: '1919'
      - id: a-kept
        title: A still holds $19 at the end
        kind: register
        register: a
        equals: $19
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Two changes. In the main program, take out `lda #$85`, so both calls get the `$19`. In
        `print`, push the byte once more after the first `pla`, and pull it back just before `rts`.
      - check: a-kept
        text: >-
          Put a breakpoint on the `rts` of `print` and press **Assemble & run**. A should be `$19`
          there, every time. In the Stack tab, the top two bytes must be the return address when
          `rts` is next.
      - check: returns
        text: >-
          Count the pushes and pulls in `print`: two `pha`, two `pla`. One too many of either and
          `rts` takes the wrong return address.

  make:
    starter: digits.asm
    solution: digits-solution.asm
    checks:
      - id: shown
        title: The top left corner shows 3?7
        kind: text
        at: $0400
        equals: '3?7'
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0403-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Press **❚▶ Step**, **Step** twice to the first `jsr digit` and press **Over**. **Step** once
        more, to the second `jsr digit` (line 9), and **Step** into it with A = 12. Open the Stack
        tab and step through `digit` until `rts` is next. What is on top of the stack, and where
        does the note say `rts` returns to?
      - check: returns
        text: >-
          On the way through `big`, the 12 (`$0C`) that `pha` pushed is still on top when `rts`
          comes. `rts` takes `$0C` and `$1B` as the return address and goes on at `$1B0D`, where
          memory holds 0, the opcode of `brk`, and BASIC starts over. Every `pha` needs its `pla`
          on every way out of the subroutine.

quiz:
  recall:
    - id: jsr-back
      question: After a subroutine's `rts`, where does the CPU go on?
      choices: [at the instruction after the jsr, back to BASIC]
      answer: at the instruction after the jsr
    - id: changes
      question: >-
        `print` of lesson 4.1 says "changes: A, $FB". A holds 7 before `jsr print`. Can you rely on
        A being 7 after it?
      choices: ['yes', 'no']
      answer: 'no'

review:
  - id: page
    question: In which page of memory is the 6502's stack?
    answer: $01
  - id: grows
    question: When a byte is pushed, SP …
    choices: [goes down by 1, goes up by 1, stays the same]
    answer: goes down by 1
  - id: pha
    question: Which instruction pushes A onto the stack?
    answer: pha
  - id: plp
    question: Which instruction pulls the flags off the stack?
    answer: plp
  - id: jsr-high
    question: Which byte of the return address does `jsr` push first?
    choices: [the high byte, the low byte]
    answer: the high byte
  - id: jsr-value
    question: >-
      A `jsr` sits at `$0820`, `$0821` and `$0822`. Which address does it push?
    answer: $0822
  - id: next-free
    question: SP is `$F6`. At which address does the next push go?
    answer: $01f6
  - id: balance
    question: >-
      A subroutine does `pha` and then `rts`, with no `pla`. Where does `rts` go?
    choices: [to a wrong address, to the instruction after the jsr]
    answer: to a wrong address
---

## Recall

From lesson 4.1.

## Learn

### A pile of bytes

The **stack** is page 1 of memory, `$0100`–`$01FF`. The CPU keeps a pile of bytes there: you put
a byte on top (a **push**) and take the top one off again (a **pull**). The last byte pushed is the
first one pulled.

The register **SP** (stack pointer) says where the next push goes: the address is `$0100` + SP.
A push stores the byte there and takes 1 off SP, so the pile grows downwards, towards `$0100`. A
pull adds 1 to SP and reads the byte there. The byte stays in memory; only SP moves past it. Source:
[masswerk, 6502 instruction set](https://www.masswerk.at/6502/6502_instruction_set.html),
"Processor Stack" and "Stack Instructions".

### What `jsr` pushes

`jsr` needs to remember where to come back to. It pushes the address of its own last byte, the
high byte first, then the low byte. `rts` pulls the two bytes and adds 1, which is the instruction
after the `jsr`:

```
$0814  jsr print  ; push $08, $16
$0817  lda #$85   ; rts comes here
```

`jsr print` takes up `$0814`, `$0815` and `$0816`, so it pushes `$0816`; `rts` adds 1 and goes on
at `$0817`.

BASIC's `SYS` starts your program the same way, so when your program starts, the top of the stack
already holds a return address into the ROM, and your last `rts` uses it. Source: masswerk, "JSR"
and "RTS".

### Pushing and pulling yourself

| Instruction | Does                                 |
| ----------- | ------------------------------------ |
| `pha`       | push A                               |
| `pla`       | pull into A, and set N and Z from it |
| `php`       | push the flags                       |
| `plp`       | pull the flags                       |

`pha` keeps A safe while A is busy with something else: `print` now keeps its byte on the stack
instead of in `$FB`, so it no longer changes `$FB`. `php` and `plp` do the same for the flags, for
example to keep C across a subroutine that changes it:

```
php         ; keep the flags
jsr print   ; changes C (lsr)
plp         ; C as before
```

(The byte `php` pushes has bits 4 and 5 set as well; `plp` ignores them. Source: masswerk, "PHP"
and "PLP".) There is no instruction to push X or Y. Copy them to A first: `txa`, `pha`, and back
with `pla`, `tax`.

### Every push needs its pull

A subroutine shares the stack with `jsr`. Whatever it pushes, it must pull again before its `rts`,
or `rts` takes the wrong bytes as the return address and jumps to some address that is not your
program.

### The Stack tab

Under the C64 screen, the **Stack** tab shows SP, where the next push goes, and the bytes on the
pile, the top first. Bytes written since the C64 last stopped are highlighted, so after a **Step**
you see what it pushed.

## Predict

Read the program. When it starts, SP is `$F6`, so the first push goes into `$01F6`. The first
`jsr print` (line 6) sits at `$0814`–`$0816`.

## Run

Press **❚▶ Step** (Assemble & step) and open the **Stack** tab under the C64 screen. SP is `$F6`,
and the top of the stack holds `$46` and `$E1`: the return address BASIC's `SYS` pushed, `$E146`.

**Step** twice, to `jsr print` on line 6, and **Step** once more. SP is now `$F4`, and the two new
bytes on top are `$16` and `$08`: `$0816`, the last byte of the `jsr`. Step over `pha`: `$19` is on
top. Step on to `pla` and step over it: A is `$19` again, and SP is back to `$F4`. Step to the `rts`
of `print`: its note says where it returns to, `$0817`. Step over it and the two bytes are gone
from the pile: SP is `$F6`.

## Modify

Make `print` give A back as it came in, so that one `lda #$19` is enough for two calls, and the
corner shows 1919.

## Make

A debugging task. The program should show 3?7 at the top left: `digit` shows a number as one digit,
and a ? when it is 10 or more. It never comes back to BASIC: the screen is wiped and READY.
appears. Find out why in the Stack tab, and fix it.
