---
id: T-003
title: Write the 6502 assembler
status: done
depends: []
decisions: [ADR-0006]
---
## Goal
`assemble()` in `src/assembler/`: source files in, bytes, listing, labels, source map and
learner-friendly diagnostics out.

## Scope
- All 56 official mnemonics and every official addressing mode, with automatic zero-page selection.
- A 64tass-compatible subset: `* = addr`, labels (global and local), constants, expressions
  (`+ - * /`, `< >` low/high byte, parentheses, `$hex`, `%binary`, decimal, `'c'` characters, `*`),
  `.byte`, `.word`, `.text` (with screen-code encoding option), `.fill`, `.include`, `.binary` is out
  of scope. Forward references. Comments with `;`.
- Diagnostics that explain: e.g. a branch out of range says how far the target is and suggests
  `jmp`; an unknown mnemonic suggests the nearest real one; a missing `#` on a likely immediate is a
  warning.
- A BASIC-stub helper so a program can be started with `RUN`.
- Document the supported syntax in `docs/assembler.md`.

## Acceptance
- A table-driven test covers every opcode/addressing-mode pair against known bytes.
- Tests for expressions, forward references, zero-page selection, branch range, includes and every
  diagnostic.
- `addressToLine` and `listing` are correct for a multi-file program.
- If `64tass` is on the PATH, a test cross-checks a sample program byte for byte; otherwise it is
  skipped with a message.

## Log

### 2026-12-12 (implementation agent)
Done:
- `src/assembler/`: `assemble(files, entry)`, `basicStub()`, opcode table, lexer, expressions,
  encodings, "did you mean" suggestions. Pure TS, no DOM/Node APIs, zero runtime dependencies.
  Interface extended (diagnostic `code`, `hint`, `endColumn`; listing `value`, `mnemonic`) and
  documented in `docs/architecture.md`; syntax and behaviour in `docs/assembler.md`.
- Syntax is a subset of `64tass -a`. Checked against the 64tass v1.60 manual and, for label colons
  and zero-page selection, its source (svn trunk `64tass.c`, `instruction.c`). Ambiguous 64tass
  behaviour is rejected with an explanation: `<`/`>` mid-expression, spaces around the index
  comma, negative immediates, numbers in `.text`, anonymous labels, symbols differing only in case.
- Opcode table generated from masswerk.at's 6502 instruction set and checked against the 64tass
  manual's opcode table (same 151 opcodes for all 56 mnemonics).

Verified: `npx vitest run src/assembler` → 294 passed, 1 skipped (the 64tass cross-check: 64tass
is not installed). Tests cover all 151 opcode/mode pairs, expressions, forward references,
zero-page selection, branch range edges, includes, local labels, listing and `addressToLine`
for a multi-file program, and one case per diagnostic code (a `Record<DiagnosticCode, …>`, so a
new code without a test fails to compile). The mockup's lesson 2.3 program gives the mockup's bytes.
`tsc` strict passes, including the module alone with `lib: ES2022` and no `types`.

Open:
- The 64tass cross-check has never run (no 64tass here). Not confirmed against a real 64tass:
  the bytes of the sample program; that a space *before* the index comma is rejected by 64tass
  (we reject it); convergence in pathological zero-page/label feedback (we settle on absolute).
- The BASIC stub and the screen-code claims are cited (C64-Wiki, sta.c64.org) but not yet run in
  the emulator; do that once T-002 lands.
- `npm test` / `npm run build` of the real scaffold not run: T-001 is not merged into this branch.

### 2026-12-12 orchestrator
Merged to main; fixed one lint error (`this` alias) and ran Prettier. On main: `npm test` passes (1 skipped: 64tass cross-check), typecheck, lint, build pass. Added `src/integration.test.ts`: the lesson 2.3 program with `basicStub` is assembled, loaded into the real emulator and started with RUN, which verifies the BASIC stub on the machine. Open: nothing has been compared with real 64tass yet, see T-013. Done.
