---
id: T-079
title: Tabs in the C64 pane for the game tools
status: todo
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
