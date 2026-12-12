---
id: T-061
title: Over on an instruction that is not a jsr runs on instead of stopping after it
status: done
depends: [T-006]
decisions: [ADR-0016]
---
## Goal
Over behaves like Step on every instruction except `jsr`, as `docs/debugger.md` says.

## Scope
Found in T-040. `Debugger.start('over')` (`src/runtime/debug.ts`) sets a return goal only when the
instruction at the PC is a `jsr` ($20). On any other instruction the goal is never reached: the
move runs until a breakpoint, or goes on in real time (measured: paused on `sta $0400,x` in lesson
2.3's `row.asm` with no breakpoints, Over returned `null`, the status said `goal: 'over'`, and the
CPU was soon in BASIC's input loop at $E5CF). With a breakpoint in a loop, Over on a plain
instruction goes once round the loop.

Likely fix: in `advance`, treat `over` without `ret` like `into` (one instruction, interrupts in
one go). Add a test next to the existing Over tests in `debug.test.ts`.

## Acceptance
- Over on `sta`, `inx`, a branch, and so on stops after that one instruction, with or without
  breakpoints. Over on `jsr` is unchanged. Covered by a test on the real emulator.

## Log

### 2026-12-12 (implementation)
- **Did**: `Goal` in `src/runtime/debug.ts` has a new `single` flag: a one-instruction move. It is
  set for `into`, and for `over` when the byte at the PC is not `jsr` ($20); `advance` now checks
  `single` where it checked `kind === 'into'`. So Over on a plain instruction is exactly Step: one
  instruction, an interrupt taken on the way runs in one go first, and breakpoints elsewhere do not
  matter. Over on `jsr` is unchanged (`ret` set, `single` false). `MoveInfo.kind` stays `over`.
  `docs/debugger.md` says so in the Moves table.
- **Tests** (`debug.test.ts`, real emulator, next to the Over tests): Over walks lesson 2.4's
  first loop `sta`, `inx`, `cpx`, `bne` (taken), `lda` one instruction each (PC after each, X = 1,
  $0400 = $51, Back works); Over on `inx` with a breakpoint on `sta $0400,x` stops at `cpx` and
  never goes round the loop; Over on a plain instruction just before an IRQ runs the handler in one
  go, then the instruction, and Back restores the snapshot byte for byte. All three fail without
  the fix (checked by reverting `debug.ts`) and pass with it.
- **Smoke**: `scripts/smoke-debugger.mjs` now presses Over twice (on `bne colour`, taken, with the
  breakpoint on it still set, and on `lda #$01`) where it pressed Step, and checks PC = $081E and
  $0820 from the worker.
- **Verified**: `npm test` 1015 passed (45 files, none skipped), `npm run build`, `npm run lint`,
  `npm run typecheck`, `npm run format:check`, `npm run test:browser` (passed, including the two
  new Over checks), `node scripts/walk-lessons.mjs` (13 lessons, 0 notes).
- **Open**: nothing.

### 2026-12-12 orchestrator

Reviewed the diff of `debug.ts` and merged to main without conflicts. On main: 1015 tests pass with
none skipped, lint, typecheck, format check and build pass, `npm run test:browser` passes and the
lesson walk completes all 13 lessons with 0 notes. Done.
