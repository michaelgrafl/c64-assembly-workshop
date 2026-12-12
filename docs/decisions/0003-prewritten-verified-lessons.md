---
id: ADR-0003
title: Prewritten lessons, verified by automated tests
status: accepted
date: 2026-12-12
decided-by: user
---
## Context
Lesson text about a 1982 machine is easy to get subtly wrong, and a wrong lesson is worse than none.

## Decision
All lessons, checks, hints and reference solutions are written up front and stored in `content/` as
Markdown with front matter. The test suite assembles every reference solution, runs it in the real
emulator and evaluates the lesson's own checks. Starter code that is meant to fail must fail.

## Consequences
- The assembler, emulator and check engine must run under Node (see `docs/architecture.md`).
- A lesson cannot be merged with code that does not work.

## Alternatives considered
Generating lessons at runtime: ruled out by ADR-0001.
