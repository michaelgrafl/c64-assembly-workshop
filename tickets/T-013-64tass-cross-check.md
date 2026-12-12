---
id: T-013
title: Cross-check the assembler against real 64tass
status: done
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

### 2026-12-12 (implementation agent)

Done:

- `scripts/build-64tass.sh`: downloads the official source release 64tass 1.60.3243
  (`https://downloads.sourceforge.net/project/tass64/source/64tass-1.60.3243-src.zip`), checks its
  SHA-256, builds it with the system C compiler and make into `.toolchain/64tass/bin/64tass`
  (gitignored). `64tass --version`: "64tass Turbo Assembler Macro V1.60.3243".
- `src/assembler/tass64.test.ts` finds `.toolchain/64tass/bin/64tass`, else `64tass` on the PATH;
  without either, the 64tass comparisons skip with "Build it with `sh scripts/build-64tass.sh`".
  Flags: `-a --quiet --no-caret-diag`.
- `src/assembler/tass64.corpus.ts`: 82 accepted programs (56 opcode programs covering all 151
  opcode/mode pairs with literal and forward-referenced zero-page/absolute operands, a test
  asserts all 151 opcodes appear; 26 feature programs: precedence, numbers/characters, forward
  references, zero-page selection and feedback, labels, local scopes, every directive, `.fill`
  placement, origins/gaps, both encodings with every supported character, nested includes with
  relative paths and encoding carry-over, three BASIC stubs, spacing/case/comments, branch range
  edges, `jmp ($xxff)`, the old sample) must give the same `.prg` byte for byte; 42 rejected
  constructs must be rejected by us, and 64tass must do what the corpus records (error text,
  warning, or exact bytes).

Differences found, and what I did:

1. Spaces around the index comma (`$0400, x`, `$0400 ,x`, `($fb), y`, `( $fb , x )`): 64tass
   accepts all of them; we rejected them claiming 64tass does not. Now accepted. **The
   `space-in-index` diagnostic code is removed from `DiagnosticCode`** (public type narrowed; no
   code outside `src/assembler/` used it).
2. Doubled brackets in an instruction operand: we accepted `lda (($fb)),y`, `jmp ((v))`,
   `lda #((2))`, `lda 1+((2))`; 64tass rejects all (it reads the inner pair as indirect). Now
   rejected with `unsupported-syntax` ("Double brackets ... 64tass reads the inner pair as
   indirect"). In data (`.byte ((2))`) both accept; still allowed.
3. Zero-page/label feedback that never settles (`* = $fd` / `lda $1ff-end` / `end`): we settled on
   absolute after 8 passes ("sticky" absolute); 64tass fails with "can't calculate stable value".
   Removed the sticky rule; such code is now an `unstable` error. Pass limit lowered from 24 to 20
   to match 64tass's MAX_PASS. Code consistent both ways (`* = $fd` / `lda end` / `end`) gives
   absolute in both.
4. Operand starting with `(` that is not wholly bracketed (`lda ($10)+1`): 64tass takes it as a
   plain address. We keep rejecting it (easy to misread as indirect) but the message/hint and docs
   no longer imply 64tass treats it as indirect.

Confirmed as documented: precedence (`*` `/` over `+` `-`, `<`/`>` lowest and applying to
everything to their right, also mid-expression: `1+<l+1` = `1+<(l+1)`, so our hint is right),
floor division, `lda $0012` → zero page, forward zero-page constants and labels, local-label
scoping (directive labels and constants don't open a scope), encodings, BASIC stub bytes, `.fill`
at start/end not emitted, gaps zero-filled. Rejections where 64tass accepts (we are stricter on
purpose, docs now say what 64tass does): `lda #-1`, numbers in `.text`, anonymous labels, case
mismatch, register/instruction names as labels, indented label without colon, `K: = 1`, empty
strings, `{clr}`, `.enc "SCREEN"`, repeated includes, overlapping parts, output past $ffff.

Verified: `npm test` (with ROMs and the local 64tass: 10 files, 577 tests, none skipped),
`npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run build` pass. Without the
binary: 125 skipped with the build hint. Mutation check: changing one opcode (adc #) makes the
cross-check fail.

Open:

- The SHA-256 in the build script is the one I downloaded; SourceForge publishes no checksum for
  the source zip to compare with.
- CI (if any) does not build 64tass, so there the comparisons skip.

### 2026-12-12 orchestrator
Merged to main. Built 64tass 1.60.3243 locally with `scripts/build-64tass.sh`; `npm test` then runs 577 tests with none skipped, all passing; lint, typecheck and format check pass. Done.
