---
id: T-004
title: Define the lesson format and build the check engine
status: todo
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
