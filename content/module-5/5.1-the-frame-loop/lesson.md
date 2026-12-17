---
title: The frame loop

predictions:
  - id: col-end
    question: What is in `col` (`$C000`) after the program has run for one second, 50 frames?
    answer: 39
    measure: { kind: memory, address: $c000 }
    explain: >-
      The ball moves one column per frame, from column 0. After 39 frames it is at the right edge,
      and from then on `beq draw` skips the move.
  - id: steps
    question: How many times does `inx` run in that second?
    answer: 39
    measure: { kind: executions, line: 20 }
    explain: >-
      Once per frame until the ball reaches column 39; after that `beq draw` jumps over it. The
      loop keeps running, but the ball stays put.
  - id: frames
    question: 'How many times does `jsr wait` on line 14 run in that second?'
    answer: 50
    measure: { kind: executions, label: loop }
    explain: >-
      Once per frame: `wait` comes back once per frame, when the beam reaches line 250, and the
      rest of the loop takes far less than a frame.

exercises:
  run:
    starter: across.asm
    library: [plot.asm]
    stop: frames
    frames: 50
    checks:
      - id: moves
        title: The ball moves one column right per frame
        kind: change
        address: $c000
        amount: 1
        every: 3-38
      - id: stops
        title: It stays at column 39
        kind: memory
        range: $c000
        equals: 39
        every: 42-50
      - id: one-ball
        title: There is one ball on row 12, never more
        kind: count
        range: $05e0-$0607
        values: $51
        min: 1
        max: 1
        every: 2-50
      - id: right
        title: In the end the ball is in the last column of row 12
        kind: memory
        range: $0607
        equals: $51

  modify:
    solution: across-slow.asm
    stop: frames
    frames: 90
    checks:
      - id: slow-20
        title: After 20 frames the ball is at about column 10
        kind: count
        range: $c000
        values: $08-$0b
        min: 1
        after: 20
      - id: slow-60
        title: After 60 frames it is at about column 30
        kind: count
        range: $c000
        values: $1c-$1f
        min: 1
        after: 60
      - id: stops
        title: After 90 frames it is at column 39
        kind: memory
        range: $c000
        equals: 39
        after: 90
      - id: one-ball
        title: There is one ball on row 12, never more
        kind: count
        range: $05e0-$0607
        values: $51
        min: 1
        max: 1
        every: 4-90
    hints:
      - >-
        The ball moves once per pass of the loop, and each pass waits for one frame. To move once
        every second frame, each pass has to wait for two.
      - check: slow-20
        text: >-
          Call `wait` twice at the top of the loop: two `jsr wait` lines, one after the other.

  make:
    starter: bounce.asm
    solution: bounce-solution.asm
    library: [plot.asm]
    stop: frames
    frames: 100
    checks:
      - id: one-ball
        title: There is one ball on row 12, never more
        kind: count
        range: $05e0-$0607
        values: $51
        min: 1
        max: 1
        every: 2-100
      - id: inside
        title: The ball stays between column 0 and column 39
        kind: count
        range: $c000
        values: $00-$27
        min: 1
        every: 1-100
      - id: right
        title: First it moves one column right per frame
        kind: change
        address: $c000
        amount: 1
        every: 5-30
      - id: right-edge
        title: It gets to column 39
        kind: memory
        range: $c000
        equals: 39
        by: 45
      - id: left
        title: Then it moves one column left per frame
        kind: change
        address: $c000
        amount: -1
        every: 45-70
      - id: left-edge
        title: It gets back to column 0
        kind: memory
        range: $c000
        equals: 0
        by: 50-90
      - id: again
        title: Then it moves right again
        kind: change
        address: $c000
        amount: 1
        every: 85-100
    hints:
      - >-
        Each pass: rub out the ball, move it one column the way `dir` says, turn round at an edge,
        draw it. `dir` is 0 while the ball moves right and 1 while it moves left.
      - check: one-ball
        text: >-
          Rub the ball out (a space with `plot`) before you change `col`, and draw it (`$51`)
          after: one ball, one place.
      - check: right
        text: >-
          Load `col` into X, `inx`, and store X back into `col`. Put a breakpoint on your
          `stx col` and press **Assemble & run**: X should go up by one each time you press ▶.
      - check: left
        text: >-
          Test `dir` first: `lda dir`, then `bne` to the code that moves left with `dex`. When X
          reaches 39 on the way right, store 1 into `dir`; when `dex` gives 0, store 0.
      - check: inside
        text: >-
          Turn round as soon as the ball reaches the edge, in the same pass: after `inx`,
          `cpx #39` and `bne` past the turn. `dex` sets Z when X becomes 0, so it needs no compare.

quiz:
  recall:
    - id: free-ram
      question: Lesson 1.1 used a block of free RAM, which nothing else uses. At which address does it start?
      answer: $c000
    - id: plot-keeps
      question: After `jsr plot`, does Y still hold the row?
      choices: ['yes', 'no']
      answer: 'yes'

review:
  - id: raster
    question: Which address holds the line the raster beam is on (its low 8 bits)?
    answer: $d012
  - id: lines
    question: How many raster lines does a PAL C64 draw per frame?
    answer: 312
  - id: per-second
    question: About how many frames does a PAL C64 draw per second?
    answer: 50
  - id: ninth-bit
    question: Which register holds the 9th bit of the raster line, in its bit 7?
    answer: $d011
  - id: twice
    question: >-
      The beam is on line 260. What does `$D012` read?
    answer: 4
  - id: jmp
    question: Write the instruction that jumps to the label `loop`.
    answer: jmp loop
  - id: sei
    question: Which instruction keeps the KERNAL's interrupt from running?
    answer: sei

introduces:
  instructions: [jmp, sei]
  addresses: [$d012]
---

## Recall

From lessons 1.1 and 4.5.

## Learn

### A program that keeps running

Every program so far did its work and went back to BASIC with `rts`, in less than a frame. A game
keeps running until you switch it off. Its main program is a loop that never ends:

```
loop: ...         ; one step
      jmp loop    ; and again
```

`jmp` goes to the label, always. It is a branch without a condition. A program like this never
shows READY. again. It stops when you press **Assemble & run** to start another program, or
**↺ Reset**.

### The beam

The C64 draws its picture line by line, from top to bottom: the **raster beam**. A PAL C64 has 312
lines, each takes 63 cycles, and the clock runs at 985 248 cycles a second, so it draws about 50
pictures a second: 50 **frames**
([C. Bauer, "The MOS 6567/6569 video controller"](https://www.zimmers.net/cbmpics/cbm/c64/vic-ii.txt),
sections 2.2 and 3.4).

`$D012` holds the line the beam is on. 312 does not fit into a byte, so the lines from 256 to 311
read as 0 to 55 there, and bit 7 of `$D011` is the 9th bit of the line (Bauer, section 3.2). A
line from 56 to 255 comes once per frame, so for those `$D012` alone is enough.

### Waiting for line 250

```
wait:  lda $d012
       cmp #250
       beq wait   ; still on 250
wait2: lda $d012
       cmp #250
       bne wait2  ; not 250 yet
       rts
```

`wait` comes back when the beam reaches line 250, the last line of the 25 text rows (Bauer,
section 3.4). The first loop matters only if the program is back within the same line, 63 cycles
later: it lets line 250 go by, so the program never runs twice in one frame.

A loop that calls `wait` once runs once per frame. The ball in this lesson moves one column per
pass, so it moves 50 columns a second. Without `wait` the loop runs as fast as the CPU can: the
ball would cross the screen in a fraction of a frame, and you would only ever see it at the edge.

The **Raster** tab under the C64 screen shows where in the frame the work happens. Open it while
the program runs: its map is one frame, line 0 at the top, and almost all of it is the loop in
`wait`, which the frame budget counts as _waiting_. The ball's work is a thin band just below line
250: the list says "your code ran on lines 250–252" and "loop 1×", once per frame. The frame
budget says your code uses fewer than 200 of 19 656 cycles.

### Keep the interrupt out

Sixty times a second the KERNAL stops your program for a moment to read the keyboard and do a few
other jobs: its **interrupt**. If that happens while the beam goes past line 250, `wait` misses the
line and the ball skips a frame. `sei` at the start turns the interrupt off.

### A byte with a name

The ball's column is a value the program keeps from frame to frame. Zero page is nearly full: `plot`
uses `$02` and `$FB`–`$FD`, which leaves one free byte, `$FE`. The free RAM at `$C000` has room, and
a line at the top gives the byte a name:

```
col = $c000
```

Now `lda col` is `lda $c000`, and `inc col` adds one to it. The name is for you and the
assembler; the program holds no extra byte for it.

### `plot` in its own file

The last line of the program is `.include "plot.asm"`. It puts the lines of the file `plot.asm`
there: `clear`, `plot` and the row tables of lesson 4.5. The file has its own tab above the
editor, so you can read it, but it is locked: it is the code you wrote, and it stays as it is.

## Predict

Read the program. After `sei` it clears the screen and starts with the ball in column 0.

## Run

Press **Assemble & run**: the ball crosses row 12 in under a second and stays at the right edge.
The program keeps running, waiting for the next frame again and again.

Put a breakpoint on `inx` (line 20) and press **Assemble & run**. The C64 stops before `inx`, once
per frame, and X is the column. Press ▶ a few times: X goes up by one each time. Type `x = 30` into
**Stop at breakpoints only when** and press **Assemble & run** again: it stops with X = `$1E`.
Empty the field and remove the breakpoint.

Now turn `jsr wait` on line 14 into a comment: type a `;` between `loop:` and `jsr`, so that the
line starts with `loop: ;jsr wait` (the label must stay). Press **Assemble & run**: the ball is at
the right edge at once. Take the `;` away again.

Last, the interrupt: turn `sei` (line 6) into a comment, `;sei`, open the **Raster** tab and press
**Assemble & run**. The budget's legend now has a part called **KERNAL interrupt**, and the list
names the line on which the interrupt came: watch it for a few seconds, and it is a different line
each time the view updates. When it lands on line 250, `wait` misses the line. Take the `;` away
again.

## Modify

Make the ball cross at half the speed: one column every second frame.

## Make

Make the ball go back and forth: right to column 39, then left back to column 0, then right again,
forever, one column per frame. Keep the direction in `dir` (`$C001`): 0 while it moves right, 1
while it moves left.
