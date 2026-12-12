---
id: T-003
title: Write the 6502 assembler
status: todo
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
