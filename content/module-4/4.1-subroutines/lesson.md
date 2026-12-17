---
title: Subroutines
introduces:
  instructions: [jsr]

predictions:
  - id: x-end
    question: What is X when the program returns?
    answer: 4
    measure: { kind: register, register: x }
    explain: >-
      Each call of `print` shows two digits and moves X on by 2, with two `inx`. Two calls: 0, then
      2, then 4.
  - id: calls
    question: How many times does the first line of `print`, `sta $fb`, run?
    answer: 2
    measure: { kind: executions, label: print }
    explain: >-
      Once per `jsr print`. The CPU never runs into `print` from above, because the main program
      ends with its own `rts` first.
  - id: third
    question: What is in `$0402`, row 0, column 2, when the program returns?
    answer: $38
    measure: { kind: memory, address: $0402 }
    explain: >-
      The second call starts at column 2 with `$85`. Its high digit is 8, and 8 is screen code
      `$38`.

exercises:
  run:
    starter: print.asm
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
    solution: score.asm
    checks:
      - id: shown
        title: The top left corner shows 010235
        kind: text
        at: $0400
        equals: '010235'
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0406-$07e7
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        Three bytes, three calls: load each byte into A and `jsr print` it, highest digits first.
        X starts at 0 once; `print` moves it on by itself.
      - check: shown
        text: >-
          The score is BCD, so each byte is written in hex: `#$01`, `#$02`, `#$35`. If digits come
          out in the wrong place, check that there is only one `ldx #0`, before the first call.
      - check: returns
        text: >-
          If the program does not come back, look at the end of the main program: it needs its own
          `rts` before `print`.

  make:
    starter: hline.asm
    solution: hline-solution.asm
    checks:
      - id: balls
        title: Row 0, columns 2 to 6, hold balls
        kind: memory
        range: $0402-$0406
        equals: $51
      - id: blocks
        title: Row 0, columns 20 to 29, hold solid blocks
        kind: memory
        range: $0414-$041d
        equals: $a0
      - id: rest
        title: Nothing else on the screen changed
        kind: unchanged
        range: $0400-$07e7
        except: [$0402-$0406, $0414-$041d]
      - id: returns
        title: Returns to BASIC within 1 frame
        kind: returns
        frames: 1
    hints:
      - >-
        A loop as in lesson 2.4, with Y counting down the cells: store A at `$0400,x`, move X on,
        count Y down, and branch back while Y is not 0. Then `rts`.
      - check: rest
        text: >-
          One cell too many or too few: use `dey` and `bne` right after it, so the loop runs exactly
          Y times. Put a breakpoint on `rts` in `hline` and press **Assemble & run**: X should be 7
          the first time, one past the last ball.
      - check: returns
        text: >-
          The subroutine must end with `rts`, after the loop. Without it the CPU runs on past the
          end of your program.

quiz:
  recall:
    - id: lsr4
      question: A holds `$85`. After four `lsr`, what is in A?
      answer: $08
    - id: data-place
      question: In lesson 2.5, where in a program does the data go?
      choices: [after the rts, before the first instruction]
      answer: after the rts

review:
  - id: jsr
    question: Which instruction calls a subroutine?
    answer: jsr
  - id: rts-where
    question: >-
      A subroutine ends with `rts`. Where does the CPU go on?
    choices: [at the instruction after the jsr, at the jsr again, back to BASIC]
    answer: at the instruction after the jsr
  - id: over
    question: In the debugger, which button runs a whole subroutine and stops after its `jsr`?
    choices: [Step, Over, To rts]
    answer: Over
  - id: over-plain
    question: What does Over do on an instruction that is not a `jsr`?
    choices: [the same as Step, runs to the end of the program]
    answer: the same as Step
  - id: place
    question: Where do the subroutines of a program go?
    choices: [after the main program's rts, before the main program]
    answer: after the main program's rts
  - id: x-after
    question: >-
      X holds 6. After `jsr print` (the `print` of this lesson), what does X hold?
    answer: 8
---

## Recall

From lessons 3.6 and 2.5.

## Learn

### Write it once, call it twice

In lesson 3.6 you printed three score bytes, each with the same eleven instructions: written out
three times, or wrapped in a loop. A **subroutine** is a piece of program with a label in front and
`rts` at the end. You write it once and run it wherever you need it with `jsr` (**j**ump to
**s**ub**r**outine):

```
jsr print   ; run print ...
lda #$85    ; ... and come back here
```

`jsr print` jumps to the label `print`. When `print` reaches its `rts`, the CPU comes back to the
instruction after the `jsr`. You know `rts` already: BASIC's `SYS` calls your program the same way,
and your last `rts` goes back to BASIC.

### Values go in registers

A subroutine gets its values in registers. `print` expects the byte in A and the column in X. It
gives a result back in a register too: X is two columns further on, so the next call goes on where
this one stopped.

Every subroutine in this course starts with a comment that says what goes **in**, what comes
**out**, and what else it **changes**:

```
; print: show a BCD byte as two
; digits in row 0
; in:      A = the byte
;          X = the column
; out:     X = after the digits
; changes: A, $FB
```

Read it before you call a subroutine. If `print` changes A, a value you keep in A is gone after the
call.

### Where subroutines go

After the main program's `rts`, like the data of lesson 2.5. The CPU should only enter a
subroutine through a `jsr`. If the main program had no `rts` of its own, the CPU would run on into
`print`, print once more, and the `rts` of `print` would go back to BASIC.

### Over

On a `jsr` line, **Step** goes into the subroutine, one instruction at a time. **Over** runs the
whole subroutine in one go and stops on the line after the `jsr`, the way you read the main
program: "print, then go on". On any other line Over is the same as Step.

## Predict

Read the program. `print` adds 2 to X each time it runs.

## Run

Press **Assemble & run**: the top left corner shows 1985.

Now press **❚▶ Step** (Assemble & step), then **Step** twice, to `jsr print` on line 6. The note
under it says what it will do. Press **Step**: the CPU is now on the first line of `print`,
`sta $fb`. Step on through `print` and watch the digits 1 and 9 appear. After its `rts` you are back
on line 7, `lda #$85`, with X = `$02`.

Step once more, to the second `jsr print` on line 8, and press **Over** this time. The whole
subroutine runs at once: the CPU stops on line 9, `rts`, with X = `$04`, and the screen shows 1985.

## Modify

Show the score of lesson 3.6, 010235, with three calls of `print`.

## Make

Write the subroutine `hline`. It draws a line of one character in row 0: A holds the screen code,
X the first column and Y how many cells. The main program is finished and calls it twice, for balls
in columns 2 to 6 and solid blocks in columns 20 to 29.
