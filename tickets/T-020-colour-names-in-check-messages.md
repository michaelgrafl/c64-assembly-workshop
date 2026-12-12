---
id: T-020
title: Name colours in memory and unchanged check messages
status: todo
depends: [T-004]
decisions: [ADR-0011]
---
## Goal
A learner in module 0 reads `$D020 is $0E (light blue), expected $02 (red)` instead of
`$D020 is $0E, expected $02`.

## Scope
- In `src/checks/evaluate.ts`, `memory` and `unchanged` details (and `describeCheck`'s expected
  text) add the colour name for addresses whose default mask is `$0F` (`$D020`–`$D02E`, colour
  RAM), using `colourText` from `src/checks/format.ts` (added in T-010 for the `ink` check).
- Update the expected strings in `src/checks/checks.test.ts` and the examples in
  `docs/lesson-format.md`.

Left out of T-010 because it changes message strings that T-007 (built in parallel) may show or
test against.

## Acceptance
Messages for colour addresses name the colours; tests updated; no other message changes.

## Log
