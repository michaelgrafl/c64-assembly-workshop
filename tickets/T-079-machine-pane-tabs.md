---
id: T-079
title: Tabs in the C64 pane for the game tools
status: done
depends: [T-005]
decisions: []
---

## Goal

The C64 pane has room for the raster view, sprite editor, character-set editor and SID view without each tool ticket rearranging the pane.

## Scope

As in mockup 4: the lower part of the C64 pane (registers, memory, watch, stack today) becomes a
tab strip that tools can register a tab in; the C64 screen and transport stay visible. Each tool
lives in its own file under `src/ui/tools/` and is added to one list. Add no tool here. Remember
the chosen tab per learner. Keep everything that exists reachable in at most one click.

## Acceptance

- Existing views work as before, at 1440 and 1280 px wide; browser smoke test and lesson walk
  pass unchanged or with updated selectors.
- `docs/architecture.md` says how a tool adds a tab.

## Log

- 2026-12-12: Implemented.
  - Layout: one tab strip below the registers holds every tool (Memory, Watch, Stack, Trace now;
    Raster, Sprites, Charset, SID later). The screen, transport, breakpoint condition, status line
    and registers sit above it and stay visible whichever tool is open. I did not copy the
    mockup's top tabs (C64 / Raster / Sprites / SID): a tab there would replace the screen, and the
    screen must stay visible. The tabs wrap to a second row beside the open tool's controls rather
    than hide a tool, so every tool is one click away. The C64 pane header is unchanged.
  - Registry: `src/ui/tools/index.ts` (`TOOLS`: id, title, component, `needs: { debugger?,
    memory? }`); infrastructure in `src/ui/tools/kit.tsx` (`ToolProps`, `useWatch`,
    `useToolState`, `ToolBar`, a portal into the strip) and `ToolTabs.tsx`. The four existing views
    became `MemoryTool`, `WatchTool`, `StackTool`, `TraceTool`; their components in
    `src/ui/machine/` and `src/ui/debugger/TraceView.tsx` are unchanged. The Memory address field
    moved into the Memory tool (shown in the strip, as before; same accessible name).
  - Only the open tool is mounted; the pane's `watch` command carries the open tool's ranges plus
    the debugger's. Change in behaviour: the stack page and the watch bytes are no longer read with
    every status while their tabs are closed (the debugger still watches zero page and the stack
    for its notes). The chosen tab is in localStorage (`workbench.machineTool`); tool state such as
    the memory address survives closing the tab (`useToolState`). Tabs: role tablist/tab/tabpanel,
    left/right arrow keys.
  - `docs/architecture.md`, "Tools in the C64 pane", says how a tool adds a tab, how it gets
    machine data and how to keep per-frame recording off while its tab is closed.
  - Verified: `npm test` 1023 passed, none skipped (8 new in `src/ui/tools/ToolTabs.test.tsx`:
    ranges of the open tool only and dropped on close, state kept across tab switches, remembered
    tab and its fallback, debugger-only tools, arrow keys, the Memory tool's ranges and address
    field). `npm run build`, `lint`, `typecheck`, `format:check` pass. `npm run test:browser`
    passes, including the new `scripts/smoke-tools.mjs` (at 1440 and 1280 px, running and paused:
    every tab inside the pane and one click opens it; screen, Run, Reset and registers inside the
    viewport with every tab open; memory field only with Memory; the tab survives a reload).
    `node scripts/walk-lessons.mjs`: 13 lessons, 0 notes. Existing selectors unchanged.
    Screenshots: `docs/progress/T-079-{1440,1280}-{running,paused}.png` (identical to before,
    as intended). With eight registered tools (a temporary local change, not committed) the tabs
    take two rows at 1280 px paused; checked by screenshot.
  - Open: the tool area is 211 px high at 1440 x 900 paused, less with two tab rows: T-095.
    Keyboard: Home/End in the tab list are not handled.

### 2026-12-12 orchestrator

Merged to main; one conflict in `scripts/smoke-browser.mjs`, resolved as a union. On main: 1038
tests pass with none skipped, lint, typecheck, format check and build pass, `npm run test:browser`
passes and the lesson walk completes all 13 lessons with 0 notes. Done. Follow-up: T-095 (room for
the open tool), to be done before the tool tickets.
