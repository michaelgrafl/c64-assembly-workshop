# C64 Assembly Workshop

Learn 6502 assembly on the Commodore 64, in the browser. A course in one pane, a code editor in the
middle and a real C64 emulator on the right. It starts with one store into the border colour and
ends with you writing Breakout and exporting it as a `.prg` file.

![Lesson 10.1: the finished Breakout running in the workshop](docs/progress/T-088-play.png)

## What is in it

- **A course of 45 lessons** in eleven modules: hex and memory, registers, loops, arithmetic,
  subroutines, the frame loop and input, sprites, interrupts, collisions, sound. Two of the lessons
  are projects with a brief and tests instead of steps: Pong and Breakout.
- **A real C64.** The emulator is [floooh/chips](https://github.com/floooh/chips) compiled to
  WebAssembly, running the original ROMs. What you write runs as it would on the machine.
- **An assembler** written for the course, with a subset of 64tass syntax and error messages meant
  for beginners. The editor shows the address and bytes of every line.
- **A debugger:** breakpoints, step, step over, step out, step back, an execution trace, cycle
  counts per line.
- **Tools under the C64 screen:** memory, watch, stack, a raster view with the frame budget, a
  sprite editor, a character-set editor and a view of the SID's registers.
- **Checks that run your program** on a second, hidden C64 and tell you what is not right yet, with
  hints one at a time and a reference solution when you are stuck.
- **A course map and a review queue** that brings questions back on a schedule.

There is no backend and no account: progress stays in your browser and can be exported to a file.
There is no AI in the app either. Feedback comes from the checks, and a "Copy for AI chat" button
puts your code and the machine's state on the clipboard if you want to ask one yourself.

## Pictures

|                                                                                                                            |                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| [![A lesson with the raster view](docs/readme/lesson-raster.png)](docs/readme/lesson-raster.png)                           | [![The debugger, paused on a line](docs/readme/debugger.png)](docs/readme/debugger.png)                                        |
| **A lesson.** The raster interrupt of lesson 7.2 splits the screen; the Raster tab shows where in the frame your code ran. | **The debugger.** Paused on a line, with what the next instruction will do, step back, and the registers and memory beside it. |
| [![Pong with the sprite view](docs/readme/pong-sprites.png)](docs/readme/pong-sprites.png)                                 | [![The course map](docs/progress/T-009-map.png)](docs/progress/T-009-map.png)                                                  |
| **Pong,** the first whole game, with the sprite tool showing the machine's eight sprites.                                  | **The course map:** modules, the review queue, and the instructions and addresses you have met.                                |

## Run it

You need Node 24 and npm 11.

```sh
git clone https://github.com/michaelgrafl/c64-assembly-workshop.git
cd c64-assembly-workshop
npm install
npm run fetch-roms
npm run dev
```

Then open the address Vite prints.

### The C64 ROMs

The emulator needs the C64's KERNAL, BASIC and character ROMs. They are copyrighted and are not in
this repository. `npm run fetch-roms` downloads them from the VICE emulator's data files into
`roms/`, which git ignores, and checks their checksums. You can also copy them from a VICE
installation; `roms/README.md` has the file names.

`npm run build` copies the ROMs into `dist/`. So a build is for your own machine: do not put it on
a public server.

## The course

| #   | Module                                                    | You build                   |
| --- | --------------------------------------------------------- | --------------------------- |
| 0   | Meet the machine: hex, the memory map, a first store      | A new border colour         |
| 1   | Registers and memory, screen and colour RAM               | Your name on the screen     |
| 2   | Flags, compare, branches, indexed addressing              | Colour bars                 |
| 3   | Carry, 16-bit maths, BCD, shifts and masks                | A score counter             |
| 4   | Subroutines, the stack, tables, `(zp),Y`                  | `plot` and a playfield      |
| 5   | The frame loop, the raster, joystick and keyboard         | A paddle moving at 50 Hz    |
| 6   | Sprites, the 9th X bit, velocity                          | A bouncing ball, then Pong  |
| 7   | Interrupts and raster interrupts                          | A score panel and a split   |
| 8   | Collisions, brick maps, custom characters, state machines | A ball that breaks bricks   |
| 9   | SID voices, envelopes, a small effects driver             | Bounce and break sounds     |
| 10  | The capstone                                              | Breakout, as `breakout.prg` |

The lessons are Markdown files with their programs next to them, in `content/`. Every reference
solution is run against its own checks in the emulator by the test suite, and so are the facts the
lesson text states about the C64.

## State

The course and the app are complete, and tested by scripts: about 2000 tests, and a walk through
every lesson in headless Chromium that also plays Pong and Breakout to the end. The exported
`breakout.prg` runs in VICE.

What scripts cannot tell has not been checked yet: nobody has listened to the sound, tried a
program on a real C64 or an NTSC machine, or used a browser other than Chromium. `HANDOFF.md` has
the list.

## For developers

`docs/design.md` has the idea, `docs/architecture.md` the module layout, `docs/decisions/` the
decision records and `docs/lesson-format.md` the format of a lesson.

### Commands

| Command                | What it does                                        |
| ---------------------- | --------------------------------------------------- |
| `npm run dev`          | Dev server with hot reload (Vite)                   |
| `npm run build`        | Typecheck, then build the static site into `dist/`  |
| `npm run preview`      | Serve the built `dist/` locally                     |
| `npm test`             | Run all tests once (Vitest)                         |
| `npm run test:watch`   | Run tests in watch mode                             |
| `npm run test:browser` | Build, then smoke-test the app in headless Chromium |
| `npm run lint`         | ESLint                                              |
| `npm run typecheck`    | TypeScript, no output                               |
| `npm run format`       | Format with Prettier (`format:check` only checks)   |
| `npm run board`        | Print the ticket board from `tickets/`              |

The browser tests need Playwright's Chromium, installed once into the project with
`npm run browser:install`. `sh scripts/build-64tass.sh` builds the real 64tass, which the assembler's
cross-check tests compare against; without it they are skipped.

After a build, `node scripts/walk-lessons.mjs [out-dir]` works through every lesson in Chromium as a
learner would (`WALK_ONLY=6.` walks one module), `node scripts/try-module-<n>.mjs` tries what the Run
steps of a module promise, and `node scripts/measure-speed.mjs` checks that the C64 keeps full speed
with every tool tab open.

### Layout

```
src/
  assembler/   6502 assembler (pure TS, no DOM)
  emulator/    C64 core behind the Machine interface (runs under Node and in a worker)
  runtime/     boot and launch, the web worker that owns the machine, MachineClient
  checks/      check engine (pure TS)
  course/      lesson format, loader, progress, review queue (pure TS)
  reference/   data of the Reference tab (pure TS)
  ui/          React: top bar, the three panes, course map
  main.tsx     browser entry point
content/       lessons and reference solutions
```

### Tests

Tests live next to the code as `*.test.ts(x)`. The default Vitest environment is `node`, so core
modules are tested without a DOM. A UI test opts in to jsdom with this comment on its first line:

```ts
// @vitest-environment jsdom
```

ESLint stops the core modules from importing React or the UI.

### How it was built

The code and the lessons were written by AI coding agents (Claude), directed by the repository's
owner. `tickets/` holds every piece of work with its log, `AGENTS.md` the rules the agents worked
under and `HANDOFF.md` the current state.

## Licence

MIT, see [LICENSE](LICENSE). The emulator core in `tools/emulator/vendor/chips/` is by Andre
Weissflog under the zlib licence (its `LICENSE` file is next to it); `src/emulator/c64.wasm` is
built from it. The C64 ROMs are not part of this repository and not covered by its licence.
