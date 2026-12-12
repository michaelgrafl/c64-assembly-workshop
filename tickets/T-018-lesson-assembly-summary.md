---
id: T-018
title: Show the learner's program in the assembler summary, not the BASIC stub
status: todo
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
