---
id: T-081
title: Write module 4: structure, `plot(x, y, char)` and a playfield
status: done
depends: [T-080]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 4: subroutines, the stack, tables, `(zp),Y`. Project: `plot(x, y, char)` and a playfield.

## Scope

About 5 lessons, for example: `jsr`/`rts` and passing values in registers (Over and the stack
  view in the debugger); `pha` `pla` `php` `plp` and what `jsr` pushes; tables of low and high
  bytes (`<` and `>`), row addresses; zero-page pointers and `(zp),y`; project: a `plot` routine
  and a playfield border drawn with it. The project's `plot` is reused by modules 5 to 8, so fix
  its interface in `content/README.md`.

Rules for every content ticket (T-010 is the model; read `content/README.md` and
`docs/lesson-format.md`):

- Extend the outline table in `content/README.md` first: per lesson, what is new. A lesson may use
  only what it or an earlier lesson introduces.
- Every lesson follows the loop Recall, Learn, Predict, Run, Modify, Make, with predictions, checks,
  hints, a review bank and `introduces`. The content harness (`npm test`) must pass: every
  reference solution passes its checks, every starter fails, every prediction is measured.
- Every C64 fact in the text gets a test against the emulator (a `facts-module-N.test.ts`) or a
  cited reference.
- Try every UI instruction in the lesson text in the real app in Chromium, and extend
  `scripts/walk-lessons.mjs` if needed so the walk completes the new lessons with 0 notes.
- New check kinds are additive in `src/checks/` and documented in `docs/lesson-format.md`.

## Acceptance

- As T-080, for modules 0 to 4.

## Log

### 2026-12-12 (implementation agent)

Done:

- Outline rows 4.1–4.5 in `content/README.md`, then five lessons in `content/module-4/`, each with
  Recall, Learn, Predict, Run, Modify, Make, predictions, checks, hints and a review bank:
  - 4.1 Subroutines: `jsr`, `rts` back to the caller, values in registers, the in/out/changes
    header, subroutines after the main `rts`, **Over**. Run: `print` (a BCD byte as two digits,
    from 3.6) called twice. Modify: 010235 in three calls. Make: write `hline` (A, X, Y in).
  - 4.2 The stack: page 1, SP, what `jsr` pushes, `pha` `pla` `php` `plp`, the Stack tab. Run:
    `print` keeping its byte with `pha`/`pla`; predictions on `$01F4`–`$01F6`. Modify: `print`
    gives A back. Make (debugging): `digit` with a `pha` and no `pla` on one path; its `rts` goes to
    `$1B0D`, a `brk`, and BASIC wipes the screen.
  - 4.3 Pointers: `sta ($fb),y`, Y added with the carry, moving a pointer by 40. Run: row 6 through
    `$04F0`. Modify: rows 6 and 7 (`cpy #80`). Make: a column of balls down column 20.
  - 4.4 Tables of addresses: `<` `>`, `rowlo`/`rowhi`, colour RAM = screen + `$D400`. Run: a ball
    at row 12, column 20. Modify: the bottom right corner. Make: a yellow diagonal.
  - 4.5 `plot` and a playfield: `plot` keeping A, X, Y (`sty $fd`/`ldy $fd`, `pha`/`pla`),
    colour from `$02`, `clear`. Run: four corners. Modify: add the colour. Make (module project):
    clear the screen and draw a light grey frame of solid blocks with two loops.
- `plot`/`clear`/row tables interface in `content/README.md`, "Shared routines: `plot`, `clear` and
  the row tables (module 4)": in A = screen code, X = column, Y = row, `$02` = colour; out A, X, Y
  unchanged; changes `$FB`–`$FD` and the flags; `$FE` is the last free zero-page byte.
- Landmark `$0100` (the stack) in `src/course/modules.ts`, introduced by 4.2. No new check kinds.
- `src/course/facts-module-4.test.ts` (18 tests): SP `$F6` at start with `$E146` on top; `jsr`
  pushes its last byte's address high byte first, `rts` +1; the 4.2 Run's `$0816`; `pha`/`pla`
  and SP, N/Z from `pla`; `php` bits 4 and 5, `plp` restoring C; `php`/`plp` around `print`; the
  4.2 Make's crash (`$1B0D` holds 0 = `brk`, screen wiped, READY. in row 1) and its fix; falling
  into `print` without the main `rts`; `(zp),y` with carry (`$04F0` + `$20`) and the zero-page wrap
  of `($ff),y`; `<`/`>`; both row tables against `$0400` + row × 40; the `$D4` colour offset; `$02`
  and `$FB`–`$FE` untouched by 100 frames of KERNAL interrupts; `plot` keeps A, X, Y and draws
  character and colour; `clear` fills exactly `$0400`–`$07E7`; `inx` from `$FF` sets Z.
  Cited (opened via fetch): masswerk 6502 instruction set (JSR, RTS, PHP, PLP, stack, ind,Y) and
  C64-Wiki Zeropage (`$02`, `$FB`–`$FE` unused). The masswerk page says nothing about the `($FF),y`
  wrap, so only the emulator test covers it and the lesson text does not mention it.
- Tests that assumed module 4 was unwritten: `src/course/map.test.ts` (`jsr` now from 4.1, `rti`
  is the not-yet example), `src/ui/CourseMap.test.tsx`, `scripts/smoke-browser.mjs` (module 4
  "ahead").
- New ticket T-109: a step-out move in the debugger (Over only works on the `jsr` itself).

Verified:

- `npm test`: 52 files, 1211 tests pass, none skipped (with the local 64tass). `npm run build`,
  `lint`, `typecheck`, `format:check` pass. `npm run test:browser` passes (module 4 "ahead" on the
  map).
- `node scripts/walk-lessons.mjs`: all 24 lessons of modules 0 to 4 completed in Chromium, 0
  notes. Its first run found 8 notes, all code blocks in module 4's Learn sections wider than the
  course pane (about 37 characters fit); rewritten narrower.
- Every UI instruction in the module 4 text and hints tried in Chromium with a Playwright script
  (not committed), against the notes, registers, Stack tab and memory it reported:
  4.1 Step into `print` and back (X = `$02` on line 7), Over on the second `jsr` (stops on line 9,
  X = `$04`, 1985 shown), the Make hint (X = 7 at `hline`'s `rts`); 4.2 Stack tab at start (SP
  `$F6`, `$46 $E1` on top), after `jsr` (`$16 $08`, highlighted), after `pha` (`$19` on top, only
  it highlighted), `pla`, the `rts` note "returns to $0817", the Modify hint (A = `$19` at
  `print`'s `rts` both times), the Make path (Over, Step, Step into `digit` with 12: `$0C $1B $08`
  on top, note "rts returns to $1B0D", bar "Paused in RAM outside your program at $1B0D: brk";
  Assemble & run wipes the screen, READY. in row 1); 4.3 `y = $10` on `sta ($fb),y` (note
  "$0500 (the address at $FB ($04F0) + Y)"), `$FB` in the memory view (`$F0 $04`), the Make hint
  (`$0414`, `$043C`); 4.4 the notes on `lda rowlo,x` and `sta ($fb),y` (`$05F4`), `x = 12` in the
  Make hint (`$05EC`); 4.5 Over on each call (A, X, Y kept), Step into the second call (`$1D $08`,
  then `$51` on top; Y `$27` after `tay`, `$00` after `ldy $fd`), the Modify hint (`$D800`, A =
  `$01`), the Make hint (`y = 12` on `iny`, both blocks of row 12 drawn). Screenshot of the
  playfield checked.

Open:

- Quiz and review answers are not machine-measured; they restate facts tested above.
- No human has worked through module 4.
- Lessons carry their own copies of `plot` and the tables until multi-file projects (T-071) land;
  module 5 will need a decision on whether to `.include` a shared file.

### 2026-12-12 orchestrator

Merged to main without conflicts. On main: 1319 tests pass with none skipped, lint, typecheck,
format check and build pass, `npm run test:browser` passes and the lesson walk completes all 24
lessons with 0 notes. Done.
Follow-up: T-109 (step out), given to the T-076 agent. Zero page: only `$FE` is free beside `plot`'s bytes; later modules keep game variables in labelled bytes.
