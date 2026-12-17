# Lesson format

How to write a lesson, and how its checks judge the learner's code. Decision record: ADR-0011.
Code: `src/course/` (format, loader, hints) and `src/checks/` (check kinds, running programs).
The two sample lessons are in `content/module-2/`; copy one to start a new lesson.

## Layout

One directory per lesson, inside one directory per module:

```
content/
  module-2/
    2.3-indexing-with-x/
      lesson.md        front matter (checks, hints, predictions) + the lesson text
      row.asm          the program the learner runs
      row2.asm         reference solution of the Modify exercise
      hearts.asm       starter of the Make exercise
      hearts-solution.asm
```

- The directory name is the lesson id (`2.3`: module 2, lesson 3), a dash and a lower-case slug. It
  must sit in `module-<n>` for its module. Lessons are ordered by number, so `2.10` follows `2.9`.
- Only `lesson.md` and `.asm` files are allowed. Any `.asm` file can be a starter, a solution or a
  file that others `.include`.
- Every program starts with `* = $0810`. The check engine puts a BASIC line `10 SYS 2064` in front,
  so the program starts with `RUN` (see [How a program is run](#how-a-program-is-run)).

## lesson.md

```markdown
---
title: Indexing with X
predictions: [...]       # optional, see Predictions
exercises:               # at least one of run, modify, make (optional in a quiz-only lesson)
  run: {...}
  modify: {...}
  make: {...}
quiz:                    # optional, see Questions
  recall: [...]
review: [...]            # optional, see Questions
introduces:              # optional, see What a lesson introduces
  instructions: [cmp, cpx, cpy, bcc, bcs]
  addresses: [$0400]
---

## Recall
...
## Learn
...
## Predict
...
## Run
...
## Modify
...
## Make
...
```

The front matter is YAML. The body is Markdown, split into the six steps of the lesson loop by
`## ` headings, which must be exactly `Recall`, `Learn`, `Predict`, `Run`, `Modify`, `Make`, in that
order. A lesson may leave steps out, but:

- each exercise needs its section (the section holds the task text), and each of the `Run`,
  `Modify` and `Make` sections needs its exercise;
- `## Predict` and `predictions` come together, and predictions need a `run` exercise;
- `quiz` questions for a step need that step's section;
- a lesson with a `quiz` may leave out `exercises` altogether: a lesson with nothing to run, such
  as number practice (`content/module-0/0.1-hex-and-binary`);
- use `###` and deeper for headings inside a step; `#` and unknown `##` headings are errors;
- nothing but blank lines may come before the first step heading.

Everything is validated strictly: unknown keys, misspelt kinds, wrong types, missing files, hints
keyed to checks that do not exist. Each problem is reported with its place, e.g.

```
content/module-2/2.3-indexing-with-x/lesson.md has 2 problems:
  exercises.make.checks[0].rnage: unknown key (did you mean "range"?); allowed: kind, range, equals, mask, id, title
  exercises.make.checks[0].range: missing
```

### Quoting text

In an unquoted YAML value, a space followed by `#` starts a comment: `question: After `cpx #$3a`, …`
reads "After `cpx". Put such a value in single quotes (`question: 'After `cpx #$3a`, …'`; a quote
inside is written twice, `''`). In a block value (`>-` or `|`, for text over several lines) `#` is
plain text and quotes are shown as written, so never quote its lines. The parser rejects a comment
after an unquoted value, a block line that starts with a quote, and a text with an odd number of
backticks (T-090).

### Numbers and ranges

- Numbers are written as in the assembler: `40`, `$28`, `%00101000`. In YAML a bare `$28` is
  text, which is fine; write decimal numbers bare.
- An address is a number up to `$ffff`. A range is `$0400-$0427`, **inclusive** at both ends; a
  single address is a one-byte range.

## Exercises

Each exercise is a program plus the checks that decide whether it is right.

| Key | | Meaning |
|---|---|---|
| `starter` | run, make: required. modify: optional | The file the learner starts from and edits. `modify` defaults to the `run` exercise's starter (the learner changes the program they just ran). |
| `solution` | modify, make: required. run: not allowed | The reference solution. The `run` starter is a complete, working example; it is its own solution. |
| `checks` | required | A list of checks, see below. |
| `hints` | optional | A list of hints, see below. |
| `frames` | optional, default `50` | How long the program may run, in PAL frames (1 frame = 19 656 cycles, 50 frames = 1 second), counted from its first instruction. |
| `stop` | optional, default `return` | `return`: the run ends when the program returns to BASIC (or when `frames` run out). `frames`: the run always lasts `frames` frames, for programs that keep running or leave an interrupt running behind them. |
| `entry` | optional, default `$0810` | The address `SYS` jumps to. |
| `runs` | optional | Scripted runs with joystick and key input, each with its own checks; with `runs`, `checks` is optional. See [Scripted runs](#scripted-runs). |
| `files` | optional | More files the learner starts from and edits, shown as tabs after the starter. See [Several files](#several-files). |
| `library` | optional | Provided files the learner can read and `.include` but not change (read-only tabs). |
| `solutionFiles` | modify, make: optional | The reference version of the learner's other files: `{ ball.asm: ball-solution.asm }`. |

The content tests require, for every exercise:

- the reference solution assembles **without errors or warnings** and passes **every** check;
- for `modify` and `make`, the unmodified starter **fails** at least one check.

### Several files

A program can be split over files (T-071, ADR-0019). Fixture:
`src/course/fixtures/module-2/2.90-files-fixture`.

```yaml
exercises:
  make:
    starter: rows.asm            # the entry file: the program starts here
    files: [fill.asm]            # more starter files the learner edits, in tab order
    library: [names.asm]         # provided, read-only
    solution: rows-solution.asm  # the entry file's reference
    solutionFiles:
      fill.asm: fill-solution.asm  # the reference version of fill.asm
```

- The editor shows the starter, then `files`, then `library`. The learner can add, rename and
  delete files, except the starter (the entry) and library files. Their files are saved per
  exercise in progress.
- The assembler starts at the starter (behind the BASIC stub) and follows `.include "name.asm"`
  (64tass syntax, paths relative to the including file). It sees the lesson's `.asm` files without
  the exercise's editable starter files, with the learner's files on top: a starter file the learner
  deleted is gone, library files always come from the lesson.
- File names use letters, digits, `_`, `-` and `/`, and end in `.asm`. A file is in at most one of
  `starter`, `solution`, `files` and `library`.
- The solution is checked with the lesson's files, the other files replaced by `solutionFiles`
  (keys of `files`, or files the solution adds); files of `files` not listed there are the same in
  the solution. The Hints tab shows every solution file under the learner's names.
- A `modify` exercise that takes the `run` starter also takes its `files` and `library`, unless it
  lists its own.
- `uses` and `avoids` look at every editable file of the learner's (the starter, `files` and files
  they added), not at library files (T-100).

## Checks

Every check has an `id` (lower case, digits and dashes, unique within the exercise; hints and
progress refer to it), a `title` (what the learner sees, e.g. "Top row is filled with ●") and a
`kind`. The engine shows each check with its title, what it requires (`expected`, e.g.
`$0400–$0427 == $51`) and what happened (`detail`).

An `assembles` check (title "Program assembles") is added in front of every exercise's checks. List
it yourself, first, only to give it another title. If the program does not assemble, every other
check is `skipped` ("needs a program that assembles").

State checks (`memory`, `unchanged`, `register`, `flag`) look at the machine when the run ends:
when the program returned to BASIC, or when its frames ran out.

| Kind | Keys | Passes when | Example failure detail |
|---|---|---|---|
| `assembles` | | No assembler errors (warnings are fine), and code is assembled at the entry address. | `row.asm line 4: …` / `nothing is assembled at $0810, where RUN starts the program; begin your code with * = $0810` |
| `memory` | `range`, `equals`, `mask`? | Every byte in `range` equals `equals`: one byte for all, or a list with one byte per address. | `39 of 40 cells correct; $D800 (row 0, column 0) is $0E (light blue), expected $01 (white)` |
| `unchanged` | `range`, `except`?, `mask`? | No byte in `range`, apart from the `except` range(s), differs from when the program started. | `$D828 (row 1, column 0) changed from $0E (light blue) to $01 (white)` |
| `register` | `register` (`a` `x` `y` `sp`), `equals` | The register holds the value. | `X is $27, expected $28` |
| `flag` | `flag` (`n` `v` `d` `i` `z` `c`), `set` (true/false) | The flag is set or clear. | `Carry flag (C) is set, expected clear` |
| `returns` | `frames` | The program returned to BASIC within `frames` frames of starting. Needs `stop: return`. | `the program was still running after 3 frames, at $0810 (row.asm line 2)` |
| `cycles` | `max` | The program returned to BASIC at most `max` cycles after its first instruction. Needs `stop: return`. | `took 1 312 cycles, 312 over the budget of 1 000` |
| `uses` | `instruction` | One of the learner's files contains the instruction (any addressing mode). | `your program never uses dex` |
| `avoids` | `instruction` | None of the learner's files contains it. | `lines 6 and 12 use inx`; with several files `fill.asm line 4 uses inx` |
| `within` | `frames`, `check` | The condition in `check` (a `memory`, `unchanged`, `register`, `flag`, `text`, `count`, `ink`, `sprite`, `picture` or `sid` check without id and title) holds at the end of some frame 1 … `frames` after the start, or when the program ends earlier. | `not true at any frame up to frame 1; last seen: $D020 is $0E (light blue), expected $02 (red)` |
| `text` | `at`, `equals` | Memory from `at` holds the text, as screen codes encoded like `.text` under `.enc "screen"`. Write letters in lower case (they are the capitals the C64 shows); capitals and characters without a screen code are rejected. | `$0400–$0402 (row 0, columns 0–2) reads "HI ", expected "HI!"; $0402 (row 0, column 2) is $20, expected $21` |
| `count` | `range`, `values`, `min`?, `max`?, `mask`? | The number of bytes in `range` whose value lies in `values` (a byte or a byte range such as `$01-$1a`) is at least `min` and at most `max` (at least one of the two). For tasks whose result is not fixed, e.g. "your name". | `$05EF–$0607 (row 12, columns 15–39): 0 cells hold $01–$1A, expected at least 2` |
| `ink` | `range`, `equals`, `blank`? | Every cell of screen memory in `range` ($0400–$07E7) that does not hold `blank` (default `$20`, space) has colour `equals` (0–15) in colour RAM. Passes when there are no characters at all, so pair it with a `count` or `text` check. | `1 of 2 characters has the wrong colour; $0401 (row 0, column 1) is $0E (light blue), expected $07 (yellow)` |

Details:

- **Masks.** Colour RAM ($D800–$DBFF) and the VIC-II colour registers ($D020–$D02E) store only 4
  bits; the other bits read as garbage or 1s (the emulator reads $D020 as $FE after boot). Checks
  compare only the low 4 bits there. `mask: $ff` compares all 8 bits; any other `mask` works too.
  When a `memory` or `unchanged` check compares those 4 bits, its messages and requirement name
  the colour: `$D020 is $0E (light blue), expected $02 (red)`, `$D020 == $02 (red)`. With another
  mask they show the plain value.
- **Memory is read as the CPU sees it** at that moment (`Machine.read`): ROM, RAM and I/O as
  currently banked. Screen and colour-RAM addresses are described as `row r, column c`, counting
  from 0 like the X register.
- **Messages** merge neighbouring cells with the same values into one run (`$0428–$044F (row 1,
  columns 0–39) are all $20, expected $51`) and list at most three runs, then `and N more cells`.
- If the run ended badly (still running at the time limit, a crash on a JAM opcode), failing state
  checks say so in brackets, e.g. `X is $00, expected $28 (the program was still running after 50
  frames, at $0812 (row.asm line 5))`.
- `uses` and `avoids` look only at the learner's own files: the starter and, in an exercise with
  several files, every editable file (T-100). Not at library files, other lesson files or the BASIC
  stub. With more than one learner file the details name the file: `fill.asm line 4 uses inx`.
- `cycles` counts every CPU cycle between the first instruction and the return, including the RTS,
  cycles the VIC-II steals on bad lines, and time spent in the KERNAL's 60 Hz interrupt handler
  when it fires meanwhile. The count is exactly reproducible, but it is not the sum of the
  instruction timings: leave a margin.

### Writing good checks

The checks are the only judge and their details are the only feedback besides the hints, so:

- Title each check with the visible goal ("Top row is white"), not the mechanism.
- Check the goal and its boundary: pair a `memory` check with an `unchanged` check around it, as in
  the samples. That is what catches off-by-one loops.
- Add `returns` to every exercise whose program should return; it turns an endless loop into a
  clear message instead of a time-out.
- Use `uses` / `avoids` sparingly, only when the lesson is about a particular instruction.

## Scripted runs

For programs that never return to BASIC and react to the joystick or the keyboard (module 5 on).
Decision record: ADR-0018. Fixture: `src/course/fixtures/module-5/5.90-joystick-fixture`.

```yaml
exercises:
  make:
    starter: paddle.asm
    solution: paddle-solution.asm
    stop: frames            # the program loops forever: run 40 frames, and that is not a failure
    frames: 40
    checks:                 # optional with runs; judged on a run without input
      - { id: drawn, title: The paddle is drawn, kind: memory, range: $07c0, equals: $a0, after: 2 }
    runs:
      - id: left
        title: With the joystick held left for 10 frames   # shown above the run's checks
        input:
          - { frames: 5-14, joy2: left }
        checks:
          - id: left-steps
            title: The paddle moves one column left per frame
            kind: change
            address: $fb
            amount: -1
            every: 6-14
          - id: left-stops
            title: It stops when the joystick is let go
            kind: change
            address: $fb
            amount: 0
            every: 16-40
      - id: still
        title: With nothing pressed
        checks:
          - { id: still, title: The paddle stays put, kind: change, address: $fb, amount: 0, every: 2-40 }
```

**Frames.** Frame F is the F-th stretch of 19 656 cycles (312 raster lines of 63 cycles, one PAL
picture) after the program's first instruction; "the end of frame F" is F × 19 656 cycles after it.
A loop that waits for one raster line runs exactly once per frame (`src/checks/scripted.test.ts`
counts it), but where in the frame that happens depends on the program, so leave a frame of slack
after the input changes before checking a step per frame.

**Runs.** Each run starts the program from the boot snapshot like every check run, with nothing
held, and lasts the exercise's `frames` unless it gives its own `frames`; `entry` and `stop` are the
exercise's. Runs run in order after the exercise's own checks; a run without `input` is the program
left alone. With `runs`, the run without input only happens if one of the exercise's own `checks`
needs it (anything but `assembles`, `uses`, `avoids`). Check ids are unique across the exercise and
its runs (hints may refer to any of them); a run has no `assembles` check of its own.

| Run key | | Meaning |
|---|---|---|
| `id` | required | Lower case, digits and dashes, unique in the exercise. |
| `title` | required | Plain words for what the run does, shown above its checks: "With the joystick held left for 10 frames". |
| `checks` | required | Checks judged on this run (any kind but `assembles`). |
| `input` | optional | What is held, and when (below). |
| `frames` | optional | How long this run lasts, up to 500. |

**Input.** A list of holds; each says during which frames something is held:

| Hold key | Meaning |
|---|---|
| `frames` | `15` (frame 15 only), `5-14` (frames 5 to 14) or `5-` (from frame 5 to the end of the run). Input for frame F is set at the start of frame F. |
| `joy2`, `joy1` | Joystick in port 2 or port 1: `up`, `down`, `left`, `right`, `fire`, several as `[up, fire]` or `up fire`, or `none`. |
| `keys` | A C64 key or a list: `space`, `a`, `return`, `f1`, `crsr_down`, `run_stop`, … (the names in `src/emulator/keyboard.ts`, any case). |

Holds may overlap: a joystick shows the directions of every hold active in that frame, and a key is
down while any hold lists it. The joystick reaches CIA 1 directly: port 2 reads in `$DC00`, port 1
in `$DC01`, bit 0 up, 1 down, 2 left, 3 right, 4 fire, **0 while held** ("Mapping the Commodore
64", 56320–56321; checked in `src/emulator/machine.test.ts` and `src/checks/scripted.test.ts`).
Port 1 shares `$DC01` with the keyboard matrix, so lessons use port 2. Keys are pressed in the
keyboard matrix (`Machine.keyDown`): a key stays down at least 2 frames and up at least 2 frames,
like a real tap, so a one-frame hold lasts 2 frames. A program sees a key by scanning the matrix
(write the line to `$DC00`, read `$DC01`; SPACE is line 7, bit 4) or through the KERNAL's keyboard
scan in its interrupt (`GETIN`), which only runs while interrupts are on.

**Checks at a frame.** Every state check (`memory`, `unchanged`, `register`, `flag`, `text`,
`count`, `ink`, `change`, `sprite`, `sprite-moves`, `picture`, `sid`) may say when it is judged, in any run or in the exercise's own checks.
Without one of these keys it is judged when the run ends, as before.

| Key | Judged | Passes when | Example failure detail |
|---|---|---|---|
| `after: 15` | at the end of frame 15 | the condition holds then | `at the end of frame 15: $00FB is $0A, expected $0B` |
| `every: 5-15` | at the end of every frame 5 to 15 (`every: 15`: frame 15) | it holds at all of them | `at the end of frame 9: $00FB went from $12 to $10, expected $11` |
| `by: 15` or `by: 5-15` | at the end of frames 1 (or 5) to 15 | it holds at one of them at least | `not true at the end of any frame up to frame 15; at the end of frame 15: …` |

`by: 15` is the same as a `within` check with `frames: 15`, written on the check itself. A frame
after the run ended (the program returned or crashed) fails: `the run ended before frame 15: the
program returned to BASIC after 0.31 frames`.

**`change`.** `{ kind: change, address: $fb, amount: -1 }` passes when the byte at `address` is its
value at the end of the frame before plus `amount` (modulo 256; `mask` as for `memory`). `amount: 0`
means it did not change. It needs `after`, `every` or `by`; for frame 1 "the frame before" is the
moment the program started. Detail: `$00FB went from $14 to $14, expected $15`. Use it for "moves
one step per frame" whatever the starting position; keep the position in a byte the lesson names
(a zero-page variable, or a sprite's X register).

**In the app** the check list shows each run's checks under its title, the title in red when one
of them fails. "Copy for AI chat" writes each such check as `run title: check title`, and the
machine state it shows is from the first failing run when the exercise has no run without input.

**Time.** A run costs its full `frames` of emulation (about 4.6 ms per frame on an idle machine
under Node, see "How a program is run") plus about 1 ms per frame sampled for timed checks. Keep
runs short: three runs of 40 frames cost about as much as a 120-frame run.

**Bytes set by the test (T-088, ADR-0025).** An input entry may store bytes into memory instead of, or as
well as, holding something: `- { frames: 10, set: { $c012: 200, $c015: 2 } }` stores 200 to
`$C012` and 2 to `$C015` once, at the start of frame 10 (where a hold of frame 10 would begin).
The frame is one number, not a span. A project's tests use it to put the ball somewhere or to set
a counter, so that a milestone can be judged in a few frames; the addresses are the ones the
brief's memory map names, and the run's title says what is set. Lessons do not need it.

## Sprite checks

For lessons with sprites (module 6 on). Ticket: T-083. Tests: `src/checks/sprites.test.ts`; the
registers are checked against the emulator's picture in `src/course/facts-module-6.test.ts`.

```yaml
- id: shown
  title: Sprite 0 is on, white, at X 176, Y 138, its picture at $2000
  kind: sprite
  sprite: 0          # 0-7
  on: true           # any of on, x, y, colour, pointer, data; at least one
  x: 176             # the whole X, 0-511, with bit 8 from $D010; or a range: 32-328
  y: 138             # 0-255, or a range: 58-234
  colour: 1          # 0-15
  data: $2000        # where its 63 bytes are: pointer x 64 (a multiple of 64)
- id: moves
  title: It moves two pixels right per frame, past X 255
  kind: sprite-moves
  sprite: 0
  dx: 2              # change of the whole X since the end of the frame before
  dy: 0              # change of Y (modulo 256)
  every: 3-60        # needs after, every or by, like change
```

| Kind | Keys | Passes when | Example failure detail |
|---|---|---|---|
| `sprite` | `sprite`, and `on`?, `x`?, `y`?, `colour`?, `pointer`?, `data`? | Every key given holds for the sprite; keys left out are not looked at. | `sprite 0 is at X 300, expected X 280`; `sprite 1 is off, expected on (bit 1 of $D015)`; `sprite 0's colour ($D027) is $07 (yellow), expected $01 (white)`; `sprite 0's data is at $2040 (pointer $81), expected $2000 (pointer $80)` |
| `sprite-moves` | `sprite`, `dx`, `dy` | Its X (with bit 8) is the X at the end of the frame before plus `dx`, and its Y the Y before plus `dy`. Needs `after`, `every` or `by`. | `at the end of frame 58: sprite 0 went from X 255, Y 138 to X 0, Y 138, expected X 256, Y 138` |

- The sprite is read from the VIC-II registers as the CPU sees them: X in `$D000` + 2n plus 256
  when bit n of `$D010` is set, Y in `$D001` + 2n, on in bit n of `$D015`, the colour in the low 4
  bits of `$D027` + n, the pointer in the last 8 bytes of screen memory (screen + `$3F8` + n, the
  screen from `$D018` bits 4–7 in the VIC-II's bank, bank 3 − `$DD00` bits 0–1), and `data` =
  bank + pointer × 64 ("Commodore 64 Programmer's Reference Guide", chapter 3).
- A `sprite` check can go inside `within`. Several wrong keys are reported together, separated by
  `;`. A range writes as `32-328`; numbers as anywhere else (`$148`).
- `sprite-moves` is the sprite's `change`: use it for "moves by dx, dy per frame" whatever the
  start, also across X 255 to 256, where a `change` check on `$D000` alone would pass a program
  that forgets bit 8. For "it reaches the wall", use `sprite` with `x` and `by`; for "it stays
  inside", `sprite` with a range and `every`.
- The checks look at the registers, not the picture: a sprite that is on with X 0 is behind the
  border and not seen, and the check does not know that.

## Picture checks

For raster splits (module 7 on). Ticket: T-085. Tests: `src/checks/picture.test.ts`.

```yaml
- id: band
  title: The border at line 140 is red
  kind: picture
  line: 140           # a raster line, 15-286 (what the picture shows)
  equals: 2           # the colour, 0-15
- id: field
  title: The screen at line 150, in the playfield, is blue
  kind: picture
  line: 150           # 51-250 for the screen
  where: screen       # border (the default) or screen
  equals: 6
  after: 100          # optional, like every state check
```

| Kind | Keys | Passes when | Example failure detail |
|---|---|---|---|
| `picture` | `line`, `equals`, `where`? | `where: border` (default): every pixel of the side borders on that raster line has the colour. `where: screen`: the most common colour between the borders on that line is the colour. | `at raster line 140 the border is $0E (light blue), expected $02 (red)`; `at raster line 100 the border changes colour ($0E (light blue), then $02 (red)), expected $02 (red) all along the line` |

- The check looks at the picture the emulated VIC-II drew (`Machine.framebufferIndexed`, 392 × 272
  pixels: raster lines 15 to 286; the 320 columns of the screen start at picture column 32, the
  border is left and right of them). Raster lines are counted as `$D012` counts them: the first
  line of the screen's top row is 51, the last line of row 24 is 250 (measured in
  `picture.test.ts` and `facts-module-7.test.ts`).
- The emulator draws into the picture as the beam goes, so at the end of a frame the picture is
  one whole frame only if the split is the same in every frame. Check a split once it is set up
  (leave a few frames), not while it changes.
- **Stay away from the line of the change.** An interrupt at line L changes the colour somewhere
  along line L or L + 1, two lines later when L is a bad line (51, 59, …: the first line of a
  character row). Check lines at least 3 away from a split; on the line of the change itself a
  `border` check fails with "changes colour".
- `screen` is the background where the line is mostly empty: it reads the most common colour, so
  a few characters or a sprite on the line do not matter, but a row of solid blocks does (a wall
  reads as the wall's colour).
- A program that returns to BASIC with its interrupt handler installed is checked with
  `stop: frames`: the run goes on for its frames after the return.

## SID checks

For sound (module 9 on). Ticket: T-087. Tests: `src/checks/sid.test.ts`.

A program cannot read back what it stored to the SID (`$D400`–`$D418` are write-only: a read gives
something else), and `memory` checks read memory the way the CPU does, so they cannot judge sound.
A `sid` check looks at the registers as they were last written and at the voice's envelope
(`Machine.sid`). It is a state check: it takes `after`, `every` and `by`, and works inside `within`.

```yaml
- id: beep-on
  title: Voice 1 plays a sawtooth at 7493 with the gate on
  kind: sid
  voice: 1
  frequency: 7493        # or a range: "7400-7600"
  waveform: sawtooth     # triangle, sawtooth, pulse, noise, none
  gate: true
  after: 5
- id: quiet-again
  title: The sound has ended by frame 40
  kind: sid
  voice: 1
  gate: false
  sounding: false
- id: loud
  title: The volume is 15
  kind: sid
  volume: 15
```

| Key | Looks at | Failure text |
| --- | --- | --- |
| `voice` | 1, 2 or 3: which voice the other keys are about. Needed by every key but `volume`. | |
| `frequency` | The 16-bit frequency (`$D400`/`$D401` for voice 1, 7 registers further for each next voice); a number or a range. | `voice 1's frequency ($D400, $D401) is 7493, expected 100` |
| `pulse` | The 12-bit pulse width (`$D402`/`$D403`); a number or a range. | `voice 1's pulse width ($D402, $D403) is 0, expected 2048` |
| `waveform` | Bits 4 to 7 of the control register (`$D404`): exactly this waveform and no other; `none` for none. | `voice 1's waveform ($D404) is sawtooth, expected pulse` |
| `gate` | Bit 0 of the control register. | `voice 1's gate (bit 0 of $D404) is on, expected off` |
| `attack`, `decay`, `sustain`, `release` | The four 4-bit halves of `$D405` and `$D406`, 0–15. | `voice 1's attack (the upper 4 bits of $D405) is 0, expected 2` |
| `sounding` | `true`: the voice's envelope is above 0. `false`: it is at 0. | `voice 1 still sounds (its envelope is at 170), expected silence` |
| `volume` | The low 4 bits of `$D418`. | `the volume ($D418) is 15, expected 8` |

- Keys left out are not looked at. A check needs at least one key besides `voice`.
- `sounding` is about the envelope only. A voice with its envelope up, but no waveform, frequency 0
  or volume 0, counts as sounding though nothing is heard; ask for those keys too when it matters.
- A sound that starts and ends between two frames a check looks at is not seen. Sounds in the
  lessons last several frames; check a start with `within` or `after`, an end with `sounding: false`.
- With sustain S the envelope settles at S × 17 (sustain 10: 170); after the gate goes off it falls
  to 0 at the release rate (measured in `sid.test.ts` and `facts-module-9.test.ts`).

## What the keys do

For joystick lessons (module 5 on). Tickets: T-066, T-116 (projects). Optional exercise key:

```yaml
exercises:
  run:
    starter: paddle.asm
    keys: joystick          # keyboard (the default), joystick or two-joysticks
```

`keys` sets the C64 pane's **Keys** menu when the exercise opens, so the learner's arrow keys move
joystick 2 at once. It is set per exercise (a Modify that takes Run's starter does not take its
`keys`). The learner can still change the menu; that choice is remembered for that exercise
(localStorage `machine.keys`) and wins over `keys` when the exercise opens again. Keys reach the C64
only while its screen has focus, never while the learner types in the editor.

| Value | Joystick 2 (port 2, `$DC00`) | Joystick 1 (port 1, `$DC01`) | Other keys |
|---|---|---|---|
| `keyboard` | none | none | type on the C64 |
| `joystick` | arrows; SPACE or Ctrl for fire | none | type on the C64 |
| `two-joysticks` | arrows; right Shift for fire | W A S D (by position); left Shift for fire | type on the C64 (SPACE too) |

- When one of the exercise's scripted runs holds the SPACE key (`keys: space` in a hold), its
  program reads SPACE: in `joystick` mode SPACE then stays a key and only Ctrl is fire. The menu
  says so ("Joystick 2 (arrows, Ctrl)").
- A **project** (see "Projects") has one `keys` on `project:` for all its milestones, with the
  same values. The learner's choice is remembered for the project as for an exercise. SPACE stays
  a key when a scripted run of any milestone holds it.
- `two-joysticks` is for two players (Pong). Port 1 shares `$DC01` with the keyboard matrix's
  columns, as on a real C64: joystick 1 reads exactly like the keys of every row the program
  selects in `$DC00` (up like `1` in row 7), and the KERNAL's keyboard scan reads it as keys (at
  the BASIC prompt, right types `2`). With `$DC00` set to `$FF` (no row selected) keys do not show
  in `$DC01` and the joystick does. Checked in `src/emulator/machine.test.ts` ("joystick 1 looks
  like keys"). A lesson that uses port 1 should say this.
- The lesson text should still say which keys move the joystick; the line under the C64 screen
  says it too, and how to get the keyboard back.

## Projects

Pong and Breakout are **projects** (T-073, ADR-0021): a brief and an ordered list of milestones,
each with tests, and no lesson loop. The learner keeps one set of files for the whole project.
Fixture: `src/course/fixtures/module-5/5.91-project-fixture` (open the app with `?fixtures`).

```
content/module-6/6.5-pong/
  lesson.md          front matter with project: + the brief
  main.asm           the learner's starting files (the starter is the entry)
  paddle.asm
  names.asm          a library file: provided, read-only
  frame-loop/        milestone frame-loop's reference: the complete program up to it
    main.asm
  paddle/            milestone paddle's reference
    main.asm
    paddle.asm
  ...
```

```yaml
---
title: Pong
project:
  starter: main.asm          # the entry file, required (it may hold little more than * = $0810)
  files: [paddle.asm]        # optional: more starting files, as in "Several files"
  library: [names.asm]       # optional: read-only files
  export: pong.prg           # the name "Export" gives the .prg file
  keys: two-joysticks        # optional: what the C64 pane's keys do (see "What the keys do")
  stop: frames               # optional defaults for every milestone: entry, frames, stop
  frames: 50
  milestones:
    - id: frame-loop                 # lower case, digits, dashes; also its solution directory
      title: A frame loop on the raster
      description: |                 # Markdown, shown under the title
        Wait for raster line 250 once per frame, forever, and make the border red.
      checks:                        # as in an exercise; at frames, see Scripted runs
        - { id: red, title: The border is red at frame 20, kind: memory, range: $d020, equals: 2, after: 20 }
      hints:
        - check: red
          text: Wait for `RASTER` to reach 250, then for it to leave 250, then `jmp` back.
    - id: paddle
      title: The paddle follows the joystick
      description: |
        ...
      frames: 40                     # optional: this milestone's own frames and stop
      runs:                          # scripted runs, as in an exercise
        - id: left
          title: With the joystick held left for 10 frames
          input: [{ frames: 5-14, joy2: left }]
          checks:
            - { id: left-steps, title: The paddle moves left, kind: change, address: $fb, amount: -1, every: 6-14 }
review: [...]                        # optional in a project
introduces: {...}                    # optional, as in a lesson
---

The brief: the spec, in Markdown. `##` headings are allowed here (Rules, Screen layout, Files,
Memory map, What each milestone's tests look at).
```

- A project has `project` instead of `exercises`, `predictions` and `quiz`. Its body is the brief,
  not step sections; `#` headings are not allowed in it.
- **Milestones** are in order. Each has `id`, `title`, `description`, and `checks`, `runs` or
  both (the same keys and kinds as an exercise; an `assembles` check comes first). `hints` key to
  the milestone's own check ids. `frames` and `stop` override the project's.
- **Reference solutions:** milestone `<id>`'s reference is the directory `<id>/`: the complete
  program up to and including that milestone, under the learner's file names, with the entry file
  under the starter's name. Library files are not copied there; the project's are used. Copy the
  previous milestone's directory and change it: each directory stands alone.
- **Keys:** `keys` (optional, `keyboard` by default) sets the C64 pane's Keys menu when the project
  opens, as an exercise's `keys` does ("What the keys do"): one value for the whole project.
- **Budget:** a milestone's runs may last at most 300 frames together (its plain run when one of
  its own `checks` needs one, plus every scripted run's frames). At about 5 ms per frame that is
  1.5 s, and "Assemble & run" can run several milestones. Longer play belongs in the browser walk.
- **The content tests** (`src/course/content.test.ts`, rules in `projectHarness`,
  `src/course/project.ts`) require, for every milestone: its reference solution assembles
  **without errors or warnings** and passes **its own and every earlier milestone's** tests; the
  **previous milestone's** reference solution (for the first milestone, the starter files)
  **fails** at least one of its tests. So every milestone asks for something new and none undoes
  an earlier one.
- **The lesson walk** (`node scripts/walk-lessons.mjs`, after `npm run build`) completes a project
  like a learner who knows the answers (T-114): for each milestone in order it puts the files of
  `<id>/` into the editor (adding the ones it lacks), presses Assemble & run, and expects that
  milestone and every earlier one passed and the next one current; at the end "✓ Project
  complete". `--fixtures` walks the fixture projects instead of `content/`.

**In the app** the course pane shows a Brief tab (the brief, then the milestones with their tests),
Hints (the current milestone's hints, its reference solution and "Copy for AI chat") and Notes.
The Hints tab's **Milestone** menu, or "Hints and reference solution →" under a passed milestone
in the Brief, shows a passed milestone's instead, to compare with its reference (T-115); later
milestones are not offered.
The **current milestone** is the first one not passed. "Assemble & run" runs the current
milestone's tests, then the following milestones' while they pass, then the earlier milestones'
(a regression shows in red but does not take the pass away). Each milestone's results appear as
they arrive. A milestone's reference solution unlocks after 3 test runs of it, or once it passed.
The project is complete when every milestone has passed. "Export" names the file `export`.

## Hints

```yaml
hints:
  - The number X starts at is how many times the loop body runs.   # general
  - check: white                                                    # while check "white" fails
    text: Put a breakpoint on `bne colour` and step the last pass …
  - diagnostic: undefined-symbol                                    # while the assembler reports it
    text: Check the label after `bne` …
```

A hint is Markdown text, optionally keyed to one failing check (`check`, an id of the same exercise)
or to an assembler diagnostic `code` (`diagnostic`, see `docs/assembler.md`, "Diagnostics"). The
app reveals hints one at a time; `hintsFor(exercise, results, diagnostics)` gives the order: keyed
hints that apply, in lesson order, then the general hints. Hints keyed to a passing check or an
absent diagnostic are left out.

## Predictions

```yaml
predictions:
  - id: x-at-end
    question: What is X when the loop ends?
    answer: $28
    measure: { kind: register, register: x }
    explain: The last cell written is $0427, but `inx` runs once more …
```

A prediction is a question about the `run` program, answered by the machine. `measure` says what to
measure when the `run` starter is run like its checks:

| `measure` | Value |
|---|---|
| `{ kind: register, register: x }` | A register (`a` `x` `y` `sp`) when the run ends. |
| `{ kind: flag, flag: z }` | 1 if the flag is set when the run ends, else 0. |
| `{ kind: memory, address: $0400 }` | The byte at the address when the run ends. |
| `{ kind: executions, line: 5 }` | How often the instruction on that line of the starter ran. |
| `{ kind: executions, label: loop }` | How often the instruction at that label ran. |
| `{ kind: sid, register: $d404 }` | The byte last stored to that SID register (`$D400`–`$D418`) when the run ends (T-087; memory does not show it). |
| `{ kind: sid, envelope: 1 }` | The envelope level, 0–255, of voice 1, 2 or 3 when the run ends. |

The content tests check every `answer` against the machine. Write the answer the way the app
should show values: `$28` shows hex, `40` decimal (`formatAnswer`). `explain` is shown after the
learner compares their guess with the machine's value.

## Questions

Questions are answered without running anything. `quiz` holds questions shown at the end of a
step's text, keyed by step: `recall` for the Recall step's questions on earlier lessons, `learn`
for practice while learning, and so on. `review` is the lesson's **review bank**: questions on its
opcodes, flags and addresses for the spaced review queue (T-009). The content tests require at
least three review questions per lesson.

```yaml
quiz:
  recall:
    - id: c8                       # unique within the lesson, quiz and review together
      question: What is `$C8` in decimal?
      answer: 200
      notation: decimal            # the learner must answer in decimal
      explain: C is 12, so ...     # optional, shown after answering
review:
  - id: border
    question: Which address holds the border colour?
    answer: $d020                  # a number: any notation counts ($d020, 53280)
  - id: bne
    question: '`bne` branches when the Z flag is …'
    choices: [set, clear]          # multiple choice; answer is one of the choices
    answer: clear
  - id: tax
    question: Which instruction copies A into X?
    answer: tax                    # text: case and spacing do not matter
  - id: store-border
    question: Write the instruction that stores A in the border colour register.
    answer: [sta $d020, sta 53280] # text with several accepted answers
```

The kind of answer follows from the keys: `choices` makes it multiple choice; a list of texts, or
a text that is not a number, makes it a text answer; otherwise it is a number. Numbers are written
as in checks (quote binary: `'%00001111'`). With `notation` (`hex`, `decimal` or `binary`) the
learner must write the number that way, with or without the `$` or `%`; without it, `$28`, `40`
and `%101000` are all right. `checkAnswer(question, input)` judges an answer and `answerText` gives
the right one as the app should show it (hex when written with `$`, as for predictions). The model
is `Question` in `src/course/questions.ts`; in a parsed lesson, `lesson.quiz[step]` and
`lesson.review` (empty when absent).

Quiz answers are not measured on the machine. Keep them to facts that a lesson's text cites or
that `src/course/facts-modules-0-2.test.ts` (and the other facts tests) check against the
emulator.

## What a lesson introduces

```yaml
introduces:
  instructions: [stx, sty, tax, tay, txa, tya]   # lower case, official mnemonics
  addresses: [$c000]                             # memory landmarks
```

For the course map (T-009): the instructions and memory landmarks the lesson teaches first. Both
keys are optional; leave `introduces` out when a lesson introduces neither. The content tests
(`src/course/modules.test.ts`) require:

- each instruction is introduced by one lesson at most;
- every instruction in a lesson's `.asm` files is introduced by that lesson or an earlier one (so
  an instruction introduced in lesson N is never used in the programs of an earlier lesson);
- each introduced instruction (`` `cmp ``) and address (`$c000`) appears in the lesson's text;
- each address is one of the landmarks in `LANDMARKS` (`src/course/modules.ts`), introduced once.

The map shows an instruction or landmark as *introduced* once the lesson is complete and *fluent*
once every review question of that lesson is in Leitner box 3 or higher (ADR-0015).

## How a program is run

Every check run, and every prediction measurement, does this on a `ProgramRunner`
(`src/checks/runner.ts`):

1. **Boot once.** The machine is cold-started and run until BASIC prints `READY.` (about 109
   frames), plus 5 frames so BASIC is waiting for input. That state is kept as a snapshot. Booting
   takes about 0.5 s and happens once per runner, not per run.
2. **Restore** the snapshot. Every run starts from exactly the same machine state, so runs are
   deterministic: the same program always gives the same results, cycle counts included.
3. **Load and RUN.** The program, with its BASIC stub, is copied into RAM like `LOAD"…",8,1`, and
   `RUN` + RETURN is put into the KERNAL keyboard buffer ($0277, length in $C6; "Mapping the
   Commodore 64"), as if typed. BASIC reaches the program in under one frame. (Typing the keys
   through the keyboard matrix would take 14 frames.)
4. **Start.** The run starts when the CPU is about to execute the first instruction at `entry`.
   This moment is **"start"**: memory is copied for `unchanged` checks, the cycle count is noted,
   and the return address `SYS` pushed on the stack is remembered. "Unchanged since start" means:
   equal to the memory at this moment, so the `RUN` that BASIC printed and the BASIC stub do not
   count as changes, and the `READY.` that BASIC prints after the program returns is never seen.
5. **Run** until one of: the program's RTS returns to `SYS` (with `stop: return`), `frames` frames
   (× 19 656 cycles) have passed since the start, or the CPU hits a JAM opcode. Interrupts and
   the KERNAL keep running as on a real C64. For `within` checks the state is sampled at the end of
   each frame since the start, and when the run ends.
6. **End.** The checks are evaluated against the memory and registers at that moment. A run that
   returned ends on an instruction boundary (registers are as the program's RTS left them); a run
   that hit its frame limit can end in the middle of an instruction.

Breakpoints are used to detect the start, the return and counted instructions, so a run costs
little more than the emulation itself. Measured under Node on the sample lessons: about 9–14 ms
per exercise check (assembling included), about 50 ms per lesson for the whole content harness, and
a time-out costs the full `frames` (about 4.6 ms of emulation per frame here). The browser should
see similar numbers; keep `frames` small for lessons whose programs return quickly.

In the app, checks run on their own `Machine` in a second web worker (ADR-0012), never on the
machine the learner is watching: the check run restores a snapshot and would wipe out what the
learner sees. Both machines boot and start programs with the same code (`src/runtime/launch.ts`),
and "Assemble & run" launches the same program the checks run. Measured in headless Chromium on the
development laptop: median 15 ms, at most 32 ms per check run of the sample lessons.
