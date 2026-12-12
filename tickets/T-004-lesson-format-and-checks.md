---
id: T-004
title: Define the lesson format and build the check engine
status: done
depends: [T-001, T-002, T-003]
decisions: [ADR-0001, ADR-0003]
---
## Goal
A lesson file format and an engine that runs a lesson's checks against a `Machine`.

## Scope
- Lesson format: Markdown plus front matter for id, title, steps (Recall, Learn, Predict, Run,
  Modify, Make), starter code, predictions, checks, hints (optionally keyed to a failing check) and
  the reference solution. Documented in `docs/lesson-format.md`.
- Check types: memory range equals / unchanged since start, register and flag values, "condition
  holds within N frames", "returns to BASIC", cycle budget, assembles, source uses / avoids an
  instruction.
- Failure messages a learner can act on, e.g. "39 of 40 cells correct; $D800 is $0E, expected $01".
- A test harness that, for every lesson in `content/`, assembles the reference solution, runs it and
  expects all checks to pass, and expects the unmodified starter code to fail the Make checks.
- Two sample lessons (from module 2, see the mockups) proving the format.

## Acceptance
- `npm test` runs the content harness against the real emulator.
- Each check type has passing and failing tests.

## Log

### 2026-12-12 — implementation (T-004 agent)

Done:

- Lesson format in `docs/lesson-format.md`, proposed as ADR-0009: one directory per lesson
  (`content/module-<m>/<m>.<n>-<slug>/`) with `lesson.md` (YAML front matter: title, exercises
  `run` / `modify` / `make` with checks, hints and run options, predictions; Markdown body split
  by `## Recall` … `## Make`) and `.asm` files for starters and solutions. Loaded with
  `import.meta.glob`, so Vitest and the Vite build read the same files. Strict validation with
  paths and "did you mean" suggestions; all problems of all lessons are reported at once.
- Check engine (`src/checks/`): assembles, memory (fill or byte list, auto low-nibble mask for
  colour RAM and VIC colour registers), unchanged since start (with `except`), register, flag,
  returns within N frames, cycle budget, uses / avoids an instruction, within N frames. Failure
  details as in the mockups ("39 of 40 cells correct; $D800 (row 0, column 0) is $0E, expected
  $01", "$D828 (row 1, column 0) changed from $0E to $01"), runs of cells merged, at most three
  listed; failing state checks also say when the program timed out or crashed.
- Run model: boot to READY. once and snapshot; per run restore, load behind `10 SYS 2064`, put
  RUN in the KERNAL keyboard buffer, start at the first instruction at $0810 ("start" = memory at
  that moment), stop at the return to BASIC / frame budget (default 50) / JAM. Deterministic.
- Course module (`src/course/`): lesson types, `parseLesson`, `loadCourse`, `checkExercise`,
  `checkSolution`, `measurePredictions` (register, flag, memory, executions of a line or label),
  `formatAnswer`, `hintsFor` (hints keyed to failing checks or diagnostic codes first).
- Sample lessons 2.3 "Indexing with X" and 2.4 "Counting down" from the mockups, each with Run,
  Modify and Make exercises, predictions and hints; 2.4's Make is the mockup's debugging exercise
  and its starter fails with exactly the mockup's messages.
- Tickets T-014 (emulator: breakpoints and step() repeat on bad-line stalls, worked around in
  `runner.ts`) and T-015 (assembler should export its diagnostic codes).

Verified:

- `npm test` (385 tests, 1 skipped as before), `npm run build`, `npm run lint`,
  `npm run typecheck`, `npm run format:check` all pass.
- `src/checks/checks.test.ts`: every check kind passes and fails on the real emulator; execution
  counting is exact across interrupts and bad lines (12 800 of 12 800); runs are deterministic.
- `src/course/content.test.ts` (the harness): solutions assemble without warnings and pass, the
  Modify / Make starters fail, every prediction answer matches the machine. Mutation-checked by
  hand: a wrong answer, a broken solution and typos in keys, kinds and headings all fail with
  clear messages. `src/course/parse.test.ts` covers the validation messages.
- Screen codes $51 (ball) and $53 (heart) checked against the character ROM
  (`src/course/facts.test.ts`); colour RAM reads $0E (light blue) after boot and $D020 reads
  $FE, observed in the emulator.
- The course module bundles with Vite and loads both lessons outside Vitest (checked with a
  throwaway library build).
- Speed: one check run is about 9-14 ms under Node (assembling included); the harness is about
  6 runs per lesson, so 60-170 ms per lesson depending on machine load, plus one boot per test
  file (about 0.5 s).

Open:

- ADR-0009 is `proposed`.
- Not in the format yet: review questions (T-009 adds a key), a text form of `memory` expected
  values (screen-coded strings, handy for module 1), joystick / keyboard input during a run
  (module 5 on). Unknown keys fail validation, so these have to be added on purpose.
- `src/emulator/machine.test.ts` "restore() then running the same cycles …" timed out once at
  the 5 s default when the machine was loaded (load average 6.5); it passes on reruns. The file
  takes about 21 s on its own. Not changed here.
- T-014 / T-015 were numbered while other agents work in parallel; renumber if they collide.


### 2026-12-12 orchestrator
Merged to main. Renumbered because of collisions with T-005: the ADR above is **ADR-0011** (accepted), and the tickets called T-014 / T-015 above are **T-016** (breakpoint repeats) and **T-017** (export diagnostic codes). Checks on main are in the commit after this merge. Note for T-007: `bootToReady` now exists in both `src/checks/` and `src/runtime/launch.ts`; unify. Done.
