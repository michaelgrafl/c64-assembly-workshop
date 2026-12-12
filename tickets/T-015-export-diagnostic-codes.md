---
id: T-015
title: Export the list of diagnostic codes from the assembler
status: todo
depends: [T-003]
decisions: [ADR-0006]
---
## Goal
Lesson validation can check a hint's `diagnostic:` key against the assembler's own list.

## Scope
- `src/assembler/` exports `DIAGNOSTIC_CODES: readonly DiagnosticCode[]` (and derives the type from
  it, or checks that the two agree).
- `src/course/diagnostic-codes.ts` (T-004) then re-exports that list instead of keeping its own
  copy; its compile-time completeness check goes away.

## Acceptance
`npm run typecheck` and `npm test` pass; there is one list of codes in the code base.

## Log
