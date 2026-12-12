---
id: T-017
title: Export the list of diagnostic codes from the assembler
status: done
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

### 2026-12-12 (small-fixes agent)

`src/assembler/types.ts` now holds `DIAGNOSTIC_CODES` (`as const`, grouped as before) and derives
`DiagnosticCode` from it; `src/assembler/index.ts` exports the list. `src/course/diagnostic-codes.ts`
is deleted, with its compile-time completeness check; `src/course/parse.ts` imports the list from
the assembler, and `src/course/index.ts` no longer re-exports it (nothing used that export).
Verified: `npm run typecheck`, `npm test` (new tests in `diagnostics.test.ts`: 30 unique codes,
every code a sample program reports is listed; `parse.test.ts` still rejects an unknown
`diagnostic:` key). `git grep DIAGNOSTIC_CODES` shows the one list.

### 2026-12-12 orchestrator
Merged to main without conflicts. On main: 994 tests pass with none skipped, lint, typecheck, format check pass, `npm run test:browser` passes and the lesson walk completes all 13 lessons with 0 notes. Done.
