---
id: T-019
title: Pass the debugger's trace to "Copy for AI chat"
status: done
depends: [T-006, T-008]
decisions: [ADR-0001]
---
## Goal
"Copy for AI chat" can include the recent execution trace once the debugger records one.

## Scope
T-008 built the export with an optional `trace` (`TraceEntry[]` in `src/course/ai-export.ts`) and
a "Include the recent trace" checkbox in `CopyForAi` that appears only when a trace is passed in.
Nothing passes one yet: wire the debugger's trace (T-006) from the Workbench to `CopyForAi`'s
`trace` prop, mapping its entries to `TraceEntry` (source line from `addressToLine`).

## Acceptance
With a trace recorded, the checkbox shows, and the copied text ends its machine section with the
last 16 instructions; a snapshot test covers it.

## Log

### 2026-12-12 (T-006 integration agent)

Done as part of merging the debugger: `useDebugger` fetches the trace while the C64 is paused and
the program in it is the one in the editor, maps it with `aiTraceEntries` (gap rows left out,
interrupt entries named, source lines from `addressToLine` without the BASIC stub) and the
Workbench passes it through `CoursePane` to `CopyForAi`. Verified: `src/ui/debugger/aiTrace.test.ts`
(real machine, lesson 2.4 stepped to bne with X = 0; snapshot
`src/course/__snapshots__/ai-export/trace.md` ends its trace with `$0823 dex … colour.asm line 14`)
and in the browser (`smoke-debugger.mjs`: checkbox shown, copied text has the paused state and the
trace).


### 2026-12-12 orchestrator
Integration branch merged to main after T-021 and T-016 (six small conflicts resolved by hand; the trace is passed through `HintsTab` to the Copy button). One debugger test asserted the stall bug that T-016 fixed; it now asserts the opposite. On main: all tests pass, lint, typecheck, format check, build pass. Done.
