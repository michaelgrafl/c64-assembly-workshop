---
id: T-008
title: Add "Copy for AI chat"
status: todo
depends: [T-007]
decisions: [ADR-0001]
---
## Goal
One button copies everything an external AI chat needs to help with the current exercise.

## Scope
Markdown export as sketched in `docs/design.md`: lesson and task, code, assembler output, check
results, machine state, relevant memory, optional trace; options "hints only" / "just tell me".

## Acceptance
Snapshot tests of the export for a passing and a failing exercise.

## Log
