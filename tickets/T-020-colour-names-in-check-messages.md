---
id: T-020
title: Name colours in memory and unchanged check messages
status: done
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

### 2026-12-12 (small-fixes agent)

`src/checks/evaluate.ts`: `memory` and `unchanged` details and `describeCheck`'s requirement name
the colour (`colourText`) for colour RAM and $D020–$D02E when the check compares the low 4 bits
(the default mask there). With an explicit other mask (e.g. `mask: $ff`) the plain value stays,
since the value is then not only a colour. A `memory` requirement with one value names it only if
both ends of the range are colour addresses; a list names each value at a colour address. No other
message changes.

Now: `39 of 40 cells correct; $D800 (row 0, column 0) is $0E (light blue), expected $01 (white)`,
`$D828 (row 1, column 0) changed from $0E (light blue) to $01 (white)`, `$D020 == $02 (red) within
5 frames`.

Updated: `checks.test.ts` (plus a new case: `mask: $ff` on $D020 keeps plain hex),
`progress.test.ts`, the AI-export snapshots `failing.md` and `trace.md`, `scripts/smoke-browser.mjs` (two
assertions), `docs/lesson-format.md` (examples and a line under "Masks"), the example in
`docs/architecture.md`. No lesson file in `content/` quotes these messages, so `content/` is
untouched. Verified: `npm test` and `npm run test:browser` pass. Left as is: the mockup
`design/mockups/2-debug-tutor.html` and old ticket text, which show the earlier wording.

### 2026-12-12 orchestrator
Merged to main without conflicts. On main: 994 tests pass with none skipped, lint, typecheck, format check pass, `npm run test:browser` passes and the lesson walk completes all 13 lessons with 0 notes. Done.
