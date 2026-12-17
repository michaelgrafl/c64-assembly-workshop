# Design

## Goal

One learner (the repo owner) goes from no 6502 knowledge to writing a small game (Pong as a
milestone, Breakout as the capstone) in C64 assembly, entirely in the browser.

## The app

Three panes, as in `design/screenshots/`:

1. **Course**: the lesson text, a step bar, predictions, checks, hints, notes.
2. **Editor**: assembly source, an "Assemble & run" button, assembler output.
3. **C64**: the emulator screen, transport controls (run, pause, step, step back, reset),
   registers and flags, and one tool at a time under them: memory, watch, stack, execution trace,
   raster view with the frame budget, sprite editor, character-set editor, SID view.

The course pane also has a **Reference** tab (instructions and memory landmarks), and the finished
program can be exported as a `.prg` file.

Plus a **course map** page with module progress, a review queue, and a map of which instructions and
memory addresses the learner has met.

The mockups predate ADR-0001: where they show a tutor chat, the real app shows prewritten hints and
a "Copy for AI chat" button.

## Teaching method

- **Make the machine visible.** Registers, flags and memory are always on screen; the learner can
  step forwards and backwards.
- **Predict before you run.** Lessons ask what a register or memory cell will hold, then show the
  real value next to the guess.
- **One lesson loop:** Recall → Learn → Predict → Run → Modify → Make. Scaffolding fades: a complete
  example, then a one-number change, then a blank file.
- **Game-first projects.** Every module ends in something visible or audible. From module 5 on, each
  project is a piece of the final game.
- **Debugging is taught.** Some exercises hand over broken code to be fixed with the debugger.
- **Spaced recall.** A short review queue of opcode, flag and address questions, weighted towards
  past mistakes, on a fixed rule-based schedule.

## Feedback without an LLM

- **Checks** are deterministic assertions on emulator state (memory ranges, registers, "within N
  frames"). They alone decide pass or fail.
- **Hints** are prewritten per exercise, optionally keyed to the check that failed, and revealed one
  at a time. A reference solution unlocks after a few attempts.
- **Copy for AI chat** puts a Markdown block on the clipboard: lesson and task, the learner's code,
  assembler output, check results, machine state, optionally the execution trace, and a first line
  asking for hints or for the answer. The learner pastes it into any chat.

## Curriculum

| # | Module | Project |
|---|---|---|
| 0 | Meet the machine: hex, memory map, first store | Change the border colour |
| 1 | Registers and memory, screen and colour RAM | Your name on the screen |
| 2 | Flags, compare, branches, indexed addressing | Colour bars |
| 3 | Carry, 16-bit maths, BCD, shifts and masks | A score counter |
| 4 | Subroutines, stack, tables, `(zp),Y` | `plot(x, y, char)` and a playfield |
| 5 | Frame loop, raster wait, joystick and keyboard | A paddle moving at 50 Hz |
| 6 | Sprites, the 9th X bit, velocity | A bouncing ball |
| ★ | Milestone: Pong | First complete game |
| 7 | IRQs and raster interrupts | Score panel plus playfield |
| 8 | Collisions, brick maps, custom characters, state machines | Ball breaks bricks |
| 9 | SID voices, ADSR, a small effects driver | Bounce and break sounds |
| 10 | Capstone: Breakout | `breakout.prg` that runs on a real C64 |

45 lessons, two of them projects (Pong and Breakout: a brief and milestones with tests instead of
steps, ADR-0021). Lessons, checks, hints and reference solutions are all written up front, and every
reference solution is run against its own checks in the emulator as an automated test.

## State

Everything above is built. It was built in slices: emulator, assembler, checks, workbench and modules
0–2 first; then the debugger extras; then the remaining modules, each after the tools it needs.
`HANDOFF.md` lists what nobody has verified yet.
