---
id: T-095
title: More room for the open tool in the C64 pane
status: done
depends: [T-079]
decisions: []
---

## Goal

The game tools (sprite editor T-074, raster view T-076, character-set editor T-075, SID view
T-077) get enough height to be usable on a 900 px high window while the C64 is paused.

## Scope

T-079 measured the open tool's area at 1440 x 900: 267 px running, 211 px paused (the paused
note and the breakpoint condition take the rest), and about 40 px less once eight tabs wrap to a
second row at 1280 px. A 24 x 21 sprite grid with a live view, or 312 raster lines, is tight in
that. Options to weigh: a vertical splitter between the screen and the tools (remembered like the
pane widths), a smaller screen when a tool asks for room, or folding the paused note into a
tooltip. The screen, transport, registers and flags must stay visible (T-079).

## Acceptance

- At 1440 x 900 and 1280 x 900, paused, the open tool has at least a stated height; browser test.
- Nothing that exists today takes more than one click to reach.

## Log

- 2026-12-12: Implemented.
  - Guarantee: at 1440 x 900 and 1280 x 900 with the default pane widths, paused or running, the
    open tool is at least 280 px high. Measured: 330 px paused and 341 px running (was 211 and
    267). With eight tabs in two rows it was 291 px paused; I checked that by adding four dummy
    tools locally and did not commit them. The C64 pane is 496 px wide at both window widths, so
    the two sizes measure the same.
  - The screen: 392 x 272 CSS px by default, one CSS pixel per C64 pixel. It was 460 x 319, a
    1.17x scale. The new default is integer-scaled at a device pixel ratio of 1 or 2, so it is
    sharper than before and 47 px shorter. `image-rendering: pixelated` is unchanged.
  - The splitter ("Resize C64 screen", horizontal) sits above the tool tabs. Dragging down or
    ArrowDown makes the screen larger, up to the pane's width, and the open tool always keeps at
    least 120 px. The screen never gets smaller than one device pixel per C64 pixel: below that,
    nearest-neighbour scaling would drop rows of characters, and smooth scaling would blur. So at
    a device pixel ratio of 1 the default is also the minimum, and at 2 the screen can go down to
    196 px wide. The width keeps the aspect ratio and snaps within 10 px to widths where each C64
    pixel is a whole number of device pixels. It is remembered in localStorage
    (`workbench.screenWidth`, written only when it differs from the default). Double-click
    restores the default.
    `src/ui/machine/screenSize.ts`; `Splitter` takes `orientation`.
  - Less height under the screen. Speed and Keys moved into the C64 pane's header, which wraps
    rather than hides them in a narrow pane. The paused note is now one line in the status line,
    next to "Show the beam". The text is cut off with an ellipsis, the whole note is in its title,
    and one click on it shows all of it (a button with `aria-expanded`). Paddings are a few px
    smaller. Paused, the rows under the screen are now the transport, the breakpoint condition,
    the status line and the registers; before there were five. No button or accessible name
    changed.
  - Verified: `npm test` 1052 passed, none skipped. New tests: `screenSize.test.ts` and
    `Splitter.test.tsx`. `App.test.tsx` now expects the third separator. `npm run build`, `lint`,
    `typecheck` and `format:check` pass. `npm run test:browser` passes; the
    `scripts/smoke-tools.mjs` checks were extended:
    - the tool is at least 280 px high at both widths, running and paused;
    - the default screen is 392 x 272;
    - Speed and Keys are in the pane;
    - one click opens the paused note and another click folds it;
    - at 1440 px the splitter makes the screen larger with the same aspect ratio, stops at the
      pane's width, keeps its size across a reload, double-click resets it, and it gets no
      smaller than 392 at a device pixel ratio of 1.

    `node scripts/walk-lessons.mjs`: 13 lessons, 0 notes. Screenshots:
    `docs/progress/T-095-{1440,1280}-{running,paused}.png`. `smoke-tools.mjs` now writes T-095
    names, and the T-079 images are kept.
  - Open: the comment on `--tools-screenshots` in `scripts/smoke-browser.mjs` still says
    `T-079-*.png`. I left it because other tickets edit that file. When the status line also
    shows a long last-move text, the paused note gets short ("Paused with…"). The full note is
    one click or a hover away. At a device pixel ratio between 1 and 2, for example 1.25 or 1.5,
    the default is not integer-scaled in device pixels; it is still nearest-neighbour, as before.

### 2026-12-12 orchestrator

Merged to main (T-095 clean; T-071 with one conflict in `scripts/smoke-browser.mjs`, resolved as a
union). On main with both: 1235 tests pass with none skipped, lint, typecheck, format check and
build pass, `npm run test:browser` passes and the lesson walk completes all 19 lessons with 0
notes. Done.
