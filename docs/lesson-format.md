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
- `uses` and `avoids` look at the starter only.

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
| `uses` | `instruction` | The learner's file contains the instruction (any addressing mode). | `your program never uses dex` |
| `avoids` | `instruction` | The learner's file does not contain it. | `lines 6 and 12 use inx` |
| `within` | `frames`, `check` | The condition in `check` (a `memory`, `unchanged`, `register`, `flag`, `text`, `count` or `ink` check without id and title) holds at the end of some frame 1 … `frames` after the start, or when the program ends earlier. | `not true at any frame up to frame 1; last seen: $D020 is $0E (light blue), expected $02 (red)` |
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
- `uses` and `avoids` look only at the learner's file (the exercise's starter), not at included
  files or the BASIC stub.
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
`count`, `ink`, `change`) may say when it is judged, in any run or in the exercise's own checks.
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

## What the keys do

For joystick lessons (module 5 on). Ticket: T-066. Optional exercise key:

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
- `two-joysticks` is for two players (Pong). Port 1 shares `$DC01` with the keyboard matrix's
  columns, as on a real C64: joystick 1 reads exactly like the keys of every row the program
  selects in `$DC00` (up like `1` in row 7), and the KERNAL's keyboard scan reads it as keys (at
  the BASIC prompt, right types `2`). With `$DC00` set to `$FF` (no row selected) keys do not show
  in `$DC01` and the joystick does. Checked in `src/emulator/machine.test.ts` ("joystick 1 looks
  like keys"). A lesson that uses port 1 should say this.
- The lesson text should still say which keys move the joystick; the line under the C64 screen
  says it too, and how to get the keyboard back.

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
