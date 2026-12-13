---
id: T-082
title: Write module 5: time and input, a paddle at 50 Hz
status: done
depends: [T-081, T-070]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 5: the frame loop, waiting for the raster, joystick and keyboard. Project: a paddle moving at 50 Hz.

## Scope

About 4 lessons: a program that does not return and a frame loop that waits on `$D012` (why
  without it the paddle moves thousands of times a second); the joystick on `$DC00` (port 2),
  active-low bits; the keyboard (KERNAL `GETIN` or the matrix: decide and say why); project: a
  paddle (characters) that moves with the joystick, stops at the walls, one step per frame.
  Checks use T-070's scripted input. The lesson text tells the learner how to use the joystick
  in the app (which keys). Use the raster view / frame budget (T-076) in the text if it is merged
  when you start; otherwise note where it should be mentioned.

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

- As T-080, for modules 0 to 5; the walk plays the joystick lessons.

## Log

### 2026-12-12 (implementation agent)

Done:

- Outline rows 5.1–5.4 in `content/README.md`, then four lessons in `content/module-5/`, each with
  Recall, Learn, Predict, Run, Modify, Make, predictions, checks (scripted runs from 5.2 on), hints
  and a review bank:
  - 5.1 The frame loop: `jmp`, a program that never returns, the beam, `$D012`, 312 lines of 63
    cycles, about 50 frames a second, `$D011` bit 7 as the 9th bit, `wait` for line 250 (and why
    it first lets line 250 go by), `sei`, a named byte `col = $c000`, `.include "plot.asm"`. Run: a
    ball crosses row 12 one column per frame. Modify: half the speed. Make: back and forth.
  - 5.2 The joystick: `$DC00` bits 0–4, 0 while held, one bit at a time with `and`, the arrow keys
    in the app (`keys: joystick`). Run: ball left/right with edge stops. Modify: up and down
    (`row = $c001`). Make: yellow while fire is held.
  - 5.3 The keyboard: select a line in `$DC00`, read `$DC01`, a table of six keys, why not
    `GETIN`. Run: a ball while SPACE is held. Modify: Q instead. Make: Z and X move the ball.
  - 5.4 A paddle (module project): `field` in a second library file `field.asm`, a paddle of five
    blocks on row 23, columns 1–34, rub out / move / draw. Run: the paddle slides to the right wall.
    Modify: seven wide. Make: the paddle moves with joystick 2 and stops at the walls.
- **Decided: `plot`, `clear` and the row tables are a read-only library file `plot.asm` from module
  5 on** (copy per lesson directory, listed in `library`, included at the end of the program; 5.1
  explains `.include` in two sentences). `field.asm` likewise from 5.4. Recorded in
  `content/README.md`, with the labels that are taken.
- **Decided: game variables are named addresses in free RAM, `col = $c000`, not labelled `.byte`s**:
  checks need a fixed address, and a `.byte` moves with the learner's code. Table of the addresses
  used in `content/README.md`.
- **Decided: the keyboard is read through the matrix (`$DC00`/`$DC01`), not `GETIN`.** `GETIN` hands
  over keys from the buffer the KERNAL interrupt fills, and the frame loop turns that interrupt off
  with `sei` (needed: without it `wait` misses line 250 now and then, 5 frames in 500 measured); and
  it reports a letter key once, not every frame while held, which is what a paddle needs. Both
  measured in `facts-module-5.test.ts`. The matrix is the same chip and the same "0 while held"
  idea as the joystick.
- Landmark `$DC01` (keyboard) in `src/course/modules.ts`. No new check kinds.
- `src/course/facts-module-5.test.ts` (22 tests): `$D012`/`$D011` bit 7 against the VIC-II's line
  over a whole frame, 312 lines, line 260 reads 4, 250 comes once per frame and 4 twice; line 250
  every 19 656 cycles, 985 248 / 19 656 ≈ 50.12; the 5.1 ball moves one column per frame and
  without `wait` is at the edge in frame 1; a loop without the first half of `wait` runs twice per
  frame; the KERNAL IRQ ($EA31) 59–61 times in 50 frames, SCNKEY ($EA87, via $FF9F) each time,
  none after `sei`; without `sei` the frame counter misses frames; `col = $c000` assembles as
  `AD 00 C0`; every joystick bit and a diagonal; `$DC00` = `$7F` at start, `$7B` with left; a line
  written to `$DC00` reads back as a held direction (README note for later modules); each of the
  six keys in its line and bit, not in another line, and in the KERNAL decode table at `$EB81`;
  `$EF` with SPACE; `GETIN` returns a held Z once with interrupts on and never after `sei`; the
  paddle program's frame work ends between line 250 and 300; every `plot.asm` equals the 4.5
  routines; `field` draws exactly the 4.5 Make's playfield.
  Cited and opened via fetch: C. Bauer's VIC-II article (sections 2.2, 3.2, 3.4: 985.248 kHz, RST8,
  312 lines × 63 cycles, display window lines 51–250) and "Mapping the Commodore 64" (archive.org
  OCR: pp. 174, 176, 177, 219, 220, 227: joystick bits, keyboard matrix, IRQ every 1/60 s, SCNKEY,
  GETIN depends on the IRQ). C64-Wiki's GETIN page is a stub and is not cited.
- `scripts/walk-lessons.mjs` plays exercises with scripted runs: for each run that holds a joystick
  direction or a key for a while it holds the matching key on the C64 screen and checks the run's
  first `change` or `memory` check (e.g. "left: holding ArrowLeft, $c000 went 20 -> 7"). New
  `WALK_ONLY=5.` to walk one module while writing.
- Tests that assumed module 5 unwritten: `src/course/map.test.ts` (`$D000` is the not-yet landmark
  now), `src/ui/CourseMap.test.tsx`, `scripts/smoke-browser.mjs` (module 5 "ahead").
- New ticket T-127: add raster-view sentences to module 5 once T-076 is merged.

Verified:

- `npm test`: 60 files, 1412 tests pass, none skipped. `npm run build`, `lint`, `typecheck`,
  `format:check` pass. `npm run test:browser` passes.
- `node scripts/walk-lessons.mjs`: all 28 lessons of modules 0 to 5 completed in Chromium, 0 notes,
  with 14 joystick/key runs played in module 5.
- Every UI instruction in the module 5 text and hints tried in Chromium with a Playwright script
  (not committed): 5.1 the `plot.asm read-only` tab; breakpoint on `inx` stops once per frame, X
  `$00 $01 $02 $03` per ▶; `x = 30` stops at X = `$1E`; removing it; the `;` before `jsr` (first
  wording put it before `loop:`, which removes the label and fails to assemble: rewritten to "between
  `loop:` and `jsr`"). 5.2 Keys menu at Joystick 2; arrows move the ball (20 → 0 → 39); `a = $7b`
  on line 19 runs until ← is pressed on the screen, then A = `$7B`, Step gives A = `$00`, Z = 1 and
  the note "the branch is not taken", Step on to `dex`; the Modify hint (`dey` stops with ↑); fire
  with SPACE and with Ctrl turns the ball yellow. 5.3 Keys menu at C64 keyboard; SPACE shows the
  ball; `a = $ef` on line 15 stops with SPACE; the Make hint stops with Z. 5.4 tabs `slide.asm |
  plot.asm read-only | field.asm read-only`; breakpoint on `inc paddle`, `$C000` in the memory
  view, paddle 1 2 3 4 per ▶; two Steps to `jsr drawpad` (row 23 empty), Over draws 5 blocks (text
  rewritten: Over was first said to apply on the line after the breakpoint); the project played
  with the arrows to both walls (1 and 34, wall blocks kept); the Make hint (`dex` stops with ←).
  Screenshot of the project checked.

Open:

- Raster view (T-076) not used; T-127 lists where to mention it: 5.1 "Waiting for line 250" and
  "Keep the interrupt out", 5.4 "Rub out, move, draw" and its Run step.
- `wait` is copied into each module 5 program; later modules may move it into a library file.
- Quiz and review answers are not machine-measured; they restate facts tested above.
- No human has worked through module 5 or played the paddle with a real keyboard by hand.

### 2026-12-12 orchestrator

Merged to main; conflicts in `content/README.md` and `scripts/walk-lessons.mjs` resolved as unions.
On main: 1491 tests pass with none skipped, lint, typecheck, format check and build pass,
`npm run test:browser` passes and the lesson walk completes all 28 lessons with 0 notes. Done.
Accepted the two departures from the brief (game variables at named addresses in free RAM; the
keyboard read through the matrix, not GETIN): both are argued and tested. Follow-up: T-127, given to
the module 6 agent.
