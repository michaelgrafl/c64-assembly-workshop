---
id: T-024
title: Editor header overflows when the debugger is paused
status: todo
depends: [T-006]
decisions: []
---

## Goal

The editor pane's header fits at the default pane width in every state.

## Problem

In `docs/progress/T-006-integrated.png` (1440 px wide, default pane widths) the "paused at $0824"
pill pushes the "Assemble & run" button past the pane's right edge: its "Ctrl+↵" hint is cut off.
The paused note under the current line is also narrow because long comment lines scroll sideways.

## Scope

Make the header degrade gracefully (drop the shortcut hint, shorten labels, or wrap) and check the
paused note at the default width and at the narrowest pane width the resize handles allow.

## Acceptance

At 1440 px with default widths and at the minimum editor width, no header control is clipped, paused
or not; verified with a screenshot.

## Log
