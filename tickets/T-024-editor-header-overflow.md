---
id: T-024
title: Editor header overflows when the debugger is paused
status: done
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

- 2026-12-12: Done, ready for review.
  - **Header** (`EditorPane.tsx`, editor-header rules in `app.css`): the header is a container
    (`container-type: inline-size`) that wraps. In order: the file tabs, then the paused pill, then
    the buttons in their own `.edacts` group. If the header is under 680 px wide, the buttons always
    get a row of their own above the tabs, whether paused or not. The shortcut hint `Ctrl+↵` is
    hidden under 460 px. Under 380 px, "to starter" of "⟲ Reset to starter" is hidden from sight
    but stays in the accessible name. At 320 px a very long pill (a jam) wraps to a third row. No
    button was renamed, and no accessible name changed.
  - **Why the buttons stay on a row of their own:** with a plain wrap, the header grew from 39 to
    78 px when the pill appeared. During Step and Over the pill comes and goes (measured: 39/78
    alternating over 9 moves at 1440 px), so the code jumped. Now the header is 79 px whether
    running or paused, at the default width at 1440 px, at 1280 px and at the narrowest editor. At
    an editor width of 680 px or more everything is on one row as before.
  - **Paused note:** its width rule assumed 300 px of gutters with a minimum of 220 px. At 374 and
    320 px it reached past the visible width and was cut off. `CodeEditor` now measures the gutters
    into `--ed-gutters`, and the note fits the rest: 302 px at 534 (was 233), 142 px at 374, 88 px
    at 320.
  - **Smoke** `scripts/smoke-header.mjs` (run from `smoke-browser.mjs`): at 1440 px with default
    widths, at 1280 px, and at the narrowest editor (stored widths clamped), it covers four states:
    running, paused (Assemble & step), an assembly error while paused, and the longest pill text
    ("CPU jammed at … (reset to recover)", set in the DOM). In each state, every header control's
    bounding box must lie inside the pane and the header. No two controls may overlap, and the
    centre of each button must hit that button. The header height must be the same paused and
    running, Reset must keep its name, and the paused note must fit inside the scroller.
    `--header-screenshots` saves `docs/progress/T-024-*.png`.
  - **Verified:** before the fix, the smoke failed 13 checks: Assemble & run and Step were clipped
    while paused at 1440 px, and almost everything was clipped at 1280 and 320 px. After the fix,
    all pass. I looked at the screenshots. `npm test`, `npm run build`, `lint`, `typecheck`,
    `format:check` and `test:browser` pass, and `walk-lessons.mjs` covers 13 lessons with 0 notes.
  - **Open:** at narrow widths the gutters take about 196 px, so the code and the note get little
    room (new ticket T-064). More than one file tab will need the tab row itself to wrap or scroll
    (T-071). The tabs already wrap, but that was not tested with many files.

### 2026-12-12 orchestrator

Merged to main without conflicts, on top of T-061. Looked at the 1440 px paused screenshot: both
buttons and the pill are whole. On main: 1015 tests pass with none skipped, lint, typecheck, format
check and build pass, `npm run test:browser` (with the new header checks) passes and the lesson
walk completes all 13 lessons with 0 notes. Done. Follow-up: T-064.
