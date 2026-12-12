---
id: ADR-0009
title: Lessons are directories of Markdown with YAML front matter plus .asm files; checks run from a boot snapshot
status: proposed
date: 2026-12-12
decided-by: T-004 (proposal)
---
## Context
About 42 lessons will be written by hand (ADR-0003). Their checks are the only judge of the learner's
code and, with prewritten hints, the only feedback (ADR-0001). The format must be pleasant to write,
strict to validate, loadable under Node (tests) and in the Vite build, and checks must be fast and
deterministic enough to run on every "Assemble & run".

## Decision
- **Layout.** One directory per lesson, `content/module-<m>/<m>.<n>-<slug>/`, holding `lesson.md` and
  the lesson's programs as `.asm` files (starters, reference solutions, includes). The lesson id
  comes from the directory name.
- **lesson.md.** YAML front matter for the machine-readable parts (title, exercises with checks,
  hints and run options, predictions); the Markdown body is split into the lesson-loop steps by
  `## Recall` … `## Make` headings. Parsed with the `yaml` package; validated strictly by our own
  code, which reports every unknown key, wrong value and dangling reference with its path.
- **Exercises** are keyed by step (`run`, `modify`, `make`). The content tests require every
  reference solution to pass all its checks without assembler warnings, and every Modify / Make
  starter to fail.
- **Loading.** `import.meta.glob` over `content/**/*.{md,asm}` (raw, eager), so Vitest and the Vite
  build load the same files the same way.
- **Running a program.** Boot to `READY.` once and keep a snapshot. Each run restores it, loads the
  program behind a `10 SYS <entry>` BASIC stub, puts `RUN` in the KERNAL keyboard buffer, and runs
  from the program's first instruction ("start", the reference for "unchanged") until it returns
  to BASIC, a frame budget runs out (default 50 frames), or the CPU jams.

Details: `docs/lesson-format.md`.

## Consequences
- Lesson programs are plain `.asm` files that also assemble with 64tass and get editor highlighting.
- Adding a check kind means extending `src/checks/spec.ts`, `evaluate.ts` and the doc's table.
- Every lesson program must start at `$0810` (or set `entry`), and run under BASIC with the KERNAL's
  interrupt active. Programs that need a different start-up need a new run option.
- Checks must run on a machine of their own in the app, because a run restores the boot snapshot.
- Cycle budgets include VIC-II steals and KERNAL interrupt time, so they need a margin.
- One dependency added: `yaml`.

## Alternatives considered
- Everything in one Markdown file with fenced code blocks for starters and solutions: one file per
  lesson, but programs could not be assembled or highlighted as files, and front matter would refer
  to blocks by position or label.
- A JSON or TypeScript lesson format: strict for free, but unpleasant for prose and code.
- Schema libraries (zod and friends): our own validator is small and gives messages tuned for this
  format, with "did you mean" suggestions.
- Typing `RUN` through the emulated keyboard: as deterministic, but 14 frames (about 65 ms) slower
  per run.
- Jumping to the program directly without BASIC: faster still, but then "returns to BASIC" would
  not be real, and programs would not start the way they do on a C64.
