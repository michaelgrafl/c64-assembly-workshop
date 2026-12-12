---
id: T-072
title: Export the assembled program as a `.prg` file
status: done
depends: [T-005]
decisions: [ADR-0002, ADR-0009]
---

## Goal

The learner can download what they wrote and run it on a real C64 or in another emulator.

## Scope

- An "Export .prg" control (top bar, as in mockup 4) that downloads the assembled program with
  its two-byte load address and the BASIC `SYS` stub, so `LOAD "*",8,1` then `RUN` starts it.
- The file name comes from the lesson or project (`breakout.prg`).
- Disabled, with a reason, while the source does not assemble.

## Acceptance

- A test loads an exported file into a fresh machine the way LOAD would (bytes at the load
  address, BASIC pointers set), types RUN, and the program runs.
- The exported bytes of a lesson program equal what real 64tass produces for the same source
  (where the local 64tass build is present).

## Log

### 2026-12-12: implemented (subagent)

**Done.**
- `src/ui/export/prg.ts`: `prgFileName` (the lesson slug without its number, so 2.4 gives
  `counting-down.prg` and a lesson `10.4-breakout` would give `breakout.prg`), `prgExport` (the
  bytes, or the reason there are none) and `downloadPrg` (a Blob and a temporary link, no backend,
  ADR-0002). The file is exactly `AssembleResult.prg` of the Workbench's current assembly, the
  same bytes "Assemble & run" launches: load address `$0801`, the `10 SYS <entry>` stub, the code.
- `src/ui/export/ExportPrg.tsx`: the "Export <name>.prg" pill. The top bar has a slot
  (`TopActionsSlot`, 1 line in `TopBar.tsx`) that the Workbench fills through a portal (3 lines in
  `Workbench.tsx`), so `App` and the top bar know nothing about assembling. While the source does
  not assemble the button is `aria-disabled` with the reason as its title ("The program does not
  assemble (an error). Fix it to export.") and a click does nothing. It follows the live assembly
  (250 ms after the last keystroke), like the editor's gutter and status line.
- Placement: the top bar, as in mockup 4, before "Review due". At 1280 px it fits with about
  150 px to spare (screenshots taken at 1280 and 1440); the pill does not shrink (`flex: none`),
  a long lesson title ellipsizes in the breadcrumb instead.
- `docs/architecture.md` (UI wiring) describes it. `scripts/smoke-export.mjs` with one import and
  one call in `smoke-browser.mjs`.

**Verified.**
- The PRG format and what LOAD does, read from the ROMs in `roms/` (KERNAL 901227-03, BASIC
  901226-01), since no web source stated the byte order: the KERNAL's serial LOAD stores the file's
  first byte in `$AE` and the second in `$AF` (`$F4D5`, `$F4E0`), so low byte first; with secondary
  address 1 it keeps that address, and returns with X/Y = the address after the last byte (`$F5A9`).
  BASIC's LOAD (`$E16F`) in direct mode stores that in VARTAB (`$E1A7`: `STX $2D; STY $2E`), prints
  READY., then CLR and LINKPRG (`$A52A`). C64-Wiki "LOAD" (",1 ... stored to the location defined
  by the first two bytes in the PRG file image") and "Zeropage" (TXTTAB `$2B/$2C` default
  2049/$0801; VARTAB `$2D/$2E` end of BASIC text + 1; `$AE/$AF` end address of LOAD) agree. Cited
  in `prg.test.ts`. C64-Wiki's "PRG" page returned 404, so `prg.ts` cites the LOAD page and the ROM.
- `prg.test.ts` (43 tests): the exported file of lesson 2.3's Make solution, loaded into a fresh
  C64 the way LOAD does (bytes at the file's load address, `$AE`, `$2D`, `$2F`, `$31` set to the
  end; deliberately not `Machine.loadPrg`), then RUN typed on the keyboard (`typeText`): the CPU
  reaches `$0810` through the stub's SYS, the bottom row fills with 40 hearts, READY. appears a
  second time. The exported bytes of all 36 lesson exercise solutions equal real 64tass 1.60.3243
  output (`-a`) for the same source (the stub plus an `.include` of the file), byte for byte.
- Browser (`smoke-export.mjs`, 1440 and 1280 px): the pill is in the top bar, whole and overlapping
  nothing; a click downloads `indexing-with-x.prg` starting `01 08 0b 08 0a 00 9e 32 30 36 34 00
  00 00` (`$0801`, `10 SYS 2064`) with `ldx #$00` at `$0810`; with an error typed in, it is
  disabled with the reason and a click downloads nothing; no page errors.
- `npm test`: 1089 passed, none skipped. `npm run build`, `lint`, `typecheck`, `format:check`:
  pass. `npm run test:browser`: passed. `node scripts/walk-lessons.mjs`: 13 lessons, 0 notes.

**Open.**
- Not tried on a real C64 or in VICE; the evidence is the emulator run and the 64tass equality.
- Multi-file projects (T-071) and project lessons (T-073): the export takes whatever the Workbench
  assembles, so it follows them; if a project gets its own name, pass it instead of `prgFileName`.
- Names are not shortened (e.g. `text-from-a-table.prg`, 17 characters). Whether that matters
  when copying the file onto a disk image (CBM file-name length) was not checked.

### 2026-12-12 orchestrator

Merged to main without conflicts. On main: 1203 tests pass with none skipped, lint, typecheck,
format check and build pass, `npm run test:browser` passes and the lesson walk completes all 19
lessons with 0 notes. Done. Not tried on a real C64 or in VICE; T-088 asks for that.
