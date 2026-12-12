---
id: T-018
title: Show the learner's program in the assembler summary, not the BASIC stub
status: done
depends: [T-007]
decisions: [ADR-0011, ADR-0012]
---
## Goal
In a lesson the editor's summary line reads "25 bytes · $0801–$081C" for the 13-byte lesson 2.3
program, because lesson programs are assembled behind their `10 SYS 2064` stub (ADR-0011) and the
summary counts every segment. The mockup shows "13 bytes · $0810–$081C". A beginner should see their
own program's size and range, and perhaps a note that a BASIC line starts it.

## Scope
`assemblySummary` in `src/ui/panes/EditorPane.tsx`: leave out bytes that come from the generated
stub file (`STUB_FILE`, e.g. via the listing), or show them separately. Update the smoke test's
expectation.

## Acceptance
Lesson 2.3's Run program shows "13 bytes · $0810–$081C"; a unit test covers a program with a stub.

## Log

### 2026-12-12 (small-fixes agent)

`assemblySummary` (`src/ui/panes/EditorPane.tsx`) counts the bytes of listing lines outside
`STUB_FILE` and takes the range from their addresses when the program has a stub; programs
without one (the scratchpad) are counted from the segments as before. No separate note about the
BASIC line: the summary already ends in "running with RUN", and the mockup shows the plain
"13 bytes · $0810–$081C".

Verified: `src/ui/panes/assemblySummary.test.ts` (lesson 2.3's `row.asm` behind its stub gives
"13 bytes · $0810–$081C" while the PRG still starts at $0801; a stub-less program with two
segments; a lesson file with no code); the browser smoke test now expects
"13 bytes · $0810–$081C" and passes ("✓ assembled in 1 ms · 13 bytes · $0810–$081C · running with
RUN").

### 2026-12-12 orchestrator
Merged to main without conflicts. On main: 994 tests pass with none skipped, lint, typecheck, format check pass, `npm run test:browser` passes and the lesson walk completes all 13 lessons with 0 notes. Done.
