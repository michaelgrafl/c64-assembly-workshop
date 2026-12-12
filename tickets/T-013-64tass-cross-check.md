---
id: T-013
title: Cross-check the assembler against real 64tass
status: todo
depends: [T-003]
decisions: [ADR-0006]
---
## Goal
Evidence that what our assembler accepts produces the same bytes in 64tass, as ADR-0006 promises.

## Scope
- Build 64tass from its official source into a gitignored project-local directory (`.toolchain/`),
  with a script `scripts/build-64tass.sh`. No system packages.
- Make `src/assembler/tass64.test.ts` find that binary (as well as one on the PATH).
- Extend the cross-check to a corpus that exercises every supported feature in `docs/assembler.md`:
  all opcode/mode pairs, every directive, expressions and precedence, zero-page selection with
  forward references, local labels, includes, `.text` encodings, the BASIC stub.
- Settle the points T-003 could not confirm (see its Log): operator precedence, space before the
  index comma, zero-page/label feedback cases. Fix the assembler or the docs where they differ.
- Also check the reverse for rejected constructs: where we reject something "because 64tass does
  something surprising", confirm what 64tass really does and correct the message if it is wrong.

## Acceptance
- With the local 64tass built, the cross-check runs (not skipped) and passes.
- `docs/assembler.md` states which 64tass version and flags were used.
- Without the binary the test still skips with a message telling how to build it.

## Log
