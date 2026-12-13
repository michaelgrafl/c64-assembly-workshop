---
id: T-085
title: Write module 7: interrupts, score panel plus playfield
status: done
depends: [T-084, T-060, T-076]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 7: IRQs and raster interrupts. Project: a score panel above the playfield.

## Scope

About 3 lessons: what an interrupt is, the KERNAL's IRQ, `sei`/`cli`, the vector at `$0314`,
  hooking it and chaining to `$EA31`; a raster interrupt (`$D012`, `$D011` bit 7, `$D01A`,
  acknowledging in `$D019`, switching off the CIA timer interrupt); project: two colour zones, a
  score panel and a playfield, with the game logic in the interrupt as the frame tick. Teach
  debugging an interrupt handler with the app's debugger (T-060) and the raster view.
  Mind T-012: don't depend on the exact horizontal position of a mid-line colour change.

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

- As T-080, for modules 0 to 7.

## Log

- 2026-12-13 (done by the orchestrator itself; the subagents were stopped by a rate limit):
  - **What is there:** `content/module-7/`: 7.1 Interrupts (hook `$0314`, a countdown driven by
    the KERNAL's interrupt), 7.2 The raster interrupt (a red band, then three stripes from a
    table), 7.3 A panel and a playfield (the module project: two screen colours split at line
    74, the 6.4 ball moved by `tick` from the interrupt at line 251, a bounce counter in the
    panel). `cli` and the landmarks `$0314`, `$D019` are introduced. Outline and conventions in
    `content/README.md` ("Interrupts").
  - **New check kind `picture`** (`src/checks/spec.ts`, `evaluate.ts`, `runner.ts`; additive):
    the colour of the border or of the screen at a raster line of the emulator's picture, for
    testing a split. Documented in `docs/lesson-format.md` ("Picture checks"), tests in
    `src/checks/picture.test.ts` (the picture's geometry is measured there).
  - **Facts:** `src/course/facts-module-7.test.ts`, 20 tests against the emulator and the ROM:
    the path `$FFFE` → `$FF48` → `jmp ($0314)` → `$EA31`, `$EA81`'s six instructions, what is on
    the stack in a handler, 60 interrupts in 50 frames, Reset restoring the vector, the raster
    line registers (bit 8 in `$D011`), what happens without the write to `$D019` and with the
    timer left on, where a colour change lands, rows against raster lines, D and interrupts.
  - **Two things the tests corrected in my first draft:** (1) a raster request is already
    waiting when the setup allows the interrupt, so the first interrupt came at line 240, not at
    the line asked for: every setup now also writes 1 to `$D019`, and 7.2 explains it. Found by
    trying the Run step in the browser. (2) I had written that a `sed` left on in a handler makes
    the interrupted program add in decimal; `rti` restores its flags, so it does not. The text
    now says what the emulator shows.
  - **In the browser:** `scripts/try-module-7.mjs` (new, kept) does what the three Run steps tell
    the learner: Assemble & run, typing on the C64 while the handler runs, a breakpoint in the
    handler after the program returned, the flags and the stack there, ▶ to the next interrupt,
    Reset, the Raster tab's list and budget, Step into `tick` and Out. All 17 checks pass. The
    lesson walk completes 7.1 to 7.3.
  - **Not done:** the step in 7.2 that comments out the two "seen" lines was measured in the
    emulator (the handler runs without end, red from the top, the main program stands still) but
    not clicked through in the browser. T-012's caution holds: no check or text depends on where
    along a line a colour changes.
- 2026-12-13 (orchestrator): full check run on the branch before merging: `npm test` 1830 of
  1831 passed, the one failure a map test that expected `$0314` to have no lesson yet (now it
  looks at `$D400`; passes); lint, typecheck, format:check, build pass; browser smoke passed;
  36 lessons walked, 0 notes. Merged into `main`. Done.
