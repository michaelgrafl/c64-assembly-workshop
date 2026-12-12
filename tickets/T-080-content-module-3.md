---
id: T-080
title: Write module 3: arithmetic, and the score counter
status: done
depends: [T-010, T-040, T-041]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 3 of the curriculum, complete and verified: carry, 16-bit maths, BCD, shifts and masks. Project: a score counter.

## Scope

About 4 lessons, for example: `clc`/`adc` and `sec`/`sbc` with the carry; 16-bit add and
  subtract, low byte first; `and` `ora` `eor`, `asl` `lsr` `rol` `ror`, masks and multiplying by
  2, 8, 40; decimal mode (`sed` `cld`) and printing a BCD score. Project: a 6-digit score on the
  screen that a subroutine-free program adds to (subroutines come in module 4).
  Include at least one debugging exercise (a forgotten `clc` is the classic).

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

- The content harness and the facts test pass; the lesson walk completes every lesson of
  modules 0 to 3 with 0 notes.
- `src/course/modules.ts`, the course map and the review queue show the new lessons.

## Log

### 2026-12-12 (implementation agent)

Done:

- Outline rows 3.1–3.6 in `content/README.md`, then six lessons in `content/module-3/`, each with
  Recall, Learn, Predict, Run, Modify, Make, predictions, checks, hints, a review bank and
  `introduces`:
  - 3.1 Adding with carry: `clc` `adc`, C as the carry, wrap past 255. Make: debugging, a forgotten
    `clc` after an add that carried.
  - 3.2 Subtracting with borrow: `sec` `sbc`, C clear = borrow, why a compare sets C. Make: 100 / 7
    by repeated subtraction (quotient in X, remainder in `$C000`).
  - 3.3 Numbers bigger than 255: 16-bit add and subtract, low byte first. Modify: the subtraction.
    Make: the address of row 24 by adding 40 in a loop.
  - 3.4 Masks: `and` `ora` `eor`. Run: row 0 coloured by `column and #$0f`. Make: reverse the
    BASIC banner in row 1 with `eor #$80`.
  - 3.5 Shifts: `asl` `lsr` `rol` `ror`, × 40 = × 32 + × 8. Make: the address of row 17 with
    shifts and a 16-bit `asl`/`rol`.
  - 3.6 Decimal mode, a score: `sed` `cld`, BCD, Z after a decimal add, printing digits, `lda $fa,x`.
    Make (module project): a 6-digit BCD score, 009985 + 250 = 010235, shown at the top left,
    without subroutines.
- `src/course/facts-module-3.test.ts` (36 tests): every adc/sbc/and/ora/eor/shift table and example
  in the text; cmp = sec + sbc flags; sta/inx/dex keep C; the BASIC banner in row 1 at start; the
  decimal table, `sbc` in decimal, Z clear after `$99 + $01` (NMOS), `#15` giving a non-BCD result,
  inx/inc/cmp binary in decimal mode, D still set 100 frames after return, and BASIC answering
  `PRINT 9+1` with `?OVERFLOW  ERROR` when a program returns with D set (typed into the keyboard
  buffer on a real emulated C64); digits 0–9 are screen codes `$30`–`$39`; `lda $fa,x` is 2 bytes.
  Cited: masswerk instruction set; Bruce Clark, "Decimal Mode" on 6502.org (sections 3.2, 3.2.2, 5,
  checked by fetching the page: Z from the binary result on the 6502, only C valid, interrupts do
  not clear D, CMP/INC binary). The masswerk page's decimal-mode section could not be confirmed,
  so 3.6 cites only Clark for decimal mode.
- Tests that assumed module 3 was unwritten: `src/course/map.test.ts` (adc now introduced by 3.1;
  `jsr` is the not-yet example), `src/ui/CourseMap.test.tsx` and `scripts/smoke-browser.mjs`
  (module 3 is "ahead", not "unwritten").

Verified:

- `npm test`: 46 files, 1108 tests pass, none skipped (with the local 64tass). `npm run build`,
  `lint`, `typecheck`, `format:check` pass. `npm run test:browser` passes.
- `node scripts/walk-lessons.mjs`: all 19 lessons of modules 0 to 3 completed in Chromium, 0 notes.
  Its first run found 7 notes in module 3: questions cut short by YAML (` #` starts a comment in a
  plain scalar; now quoted) and a code block wider than the pane in 3.3 (rewrapped).
- Every UI instruction in the module 3 text and hints tried in Chromium with a Playwright script
  (not committed): Assemble & step + Step through 3.1, 3.2, 3.5, 3.6 (notes show the sum with C,
  "(decimal mode)" for a decimal `adc`, D lit after `sed`, A `$24` → `$02` → `$32`); the breakpoint
  on `adc #$00` in 3.3 with `$FB` typed into the memory view (`$00FB` = `$18`, highlighted); the
  `x = $14` condition on `and #$0f` in 3.4 (note "AND $0F = $04"); the Make hints of 3.1 (C set at
  `adc #2`), 3.2, 3.3 (`$0428`, `$0450` on successive `dex` stops), 3.4, 3.5 (`$0220` before `clc`)
  and 3.6 (`$35 $02 $01` before printing). Screens of 3.4 and 3.6 looked at: the 16-colour row with
  three blue-on-blue gaps, "24" in the corner. No lesson text uses Over.

Open:

- T-090 (new): the same YAML truncation exists in the review banks of 1.2 and 2.2 (4 questions),
  and the harness does not catch it.
- Quiz and review answers are not machine-measured; they restate facts tested above.
- No human has worked through module 3.

### 2026-12-12 orchestrator

Merged to main without conflicts. Read lesson 3.6's Learn step: sound, in the voice of modules 0 to
2, facts tested or cited. On main: 1142 tests pass with none skipped, lint, typecheck, format check
and build pass, `npm run test:browser` passes and the lesson walk completes all 19 lessons with 0
notes (slow under load: more than 10 minutes). Done. Follow-up: T-090, given to the module 4 agent.
