---
id: T-019
title: Pass the debugger's trace to "Copy for AI chat"
status: todo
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
