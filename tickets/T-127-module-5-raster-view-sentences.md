---
id: T-127
title: Mention the raster view in module 5 once it exists
status: done
depends: [T-076, T-082]
decisions: [ADR-0003]
---

## Goal

Module 5 (T-082) was written while the raster view / frame budget (T-076) was being built, so its
lessons explain where in the frame the work happens without the tool. Once T-076 is merged, add a
sentence (and a UI instruction, tried in Chromium) at these places:

- 5.1 Learn, "Waiting for line 250": the raster view shows the loop waiting in `wait` for most of
  the frame and the ball's work as a short stretch starting at line 250.
- 5.1 Learn, "Keep the interrupt out" (or its Run step): with `sei` taken out, the KERNAL
  interrupt shows up in the frame, now and then across line 250.
- 5.4 Learn, "Rub out, move, draw": the frame budget shows how little of the frame the paddle's ten
  `plot` calls take (measured in `src/course/facts-module-5.test.ts`: the work ends between line
  250 and line 300).
- 5.4 Run: after the breakpoint on `inc paddle`, the raster view shows the beam below the text
  rows while the paddle is redrawn.

## Scope

Lesson text in `content/module-5/` and, if the tool needs it, the walk in
`scripts/walk-lessons.mjs`. Every new fact gets a test or a citation as before.

## Log

### 2026-12-12 (implementation agent)

Done: four additions, each tried in Chromium (Playwright script, not committed, on the built app):

- 5.1 Learn, "Waiting for line 250": a paragraph on the **Raster** tab: the map is mostly the wait
  loop (counted as _waiting_), the work a thin band below line 250, the list says "your code ran on
  lines 250–252" and "loop 1×", the budget under 200 cycles. Measured: "your code uses 178 of
  19 656 cycles", "ran: loop 1×, draw 1×, wait 1×, wait2 2 044×, plot 2×".
- 5.1 Run: a last paragraph: comment out `sei` (line 6), open the tab, Assemble & run; the legend
  gets a **KERNAL interrupt** part and the list names the interrupt's line, a different one each
  update. Measured: legend "KERNAL interrupt 219" (438 in a frame with two), the interrupt on lines
  83, 64, 143, 171, 203, 180 in six looks. The text does not quote the list's wording, because the
  list calls this CIA timer interrupt a "raster interrupt" (new ticket T-141).
- 5.4 Learn, "Rub out, move, draw": the budget says about 830 cycles (measured 830 and 835), mostly
  the ten `plot` calls (legend "plot 690"), on lines 250–263; row 23 is lines 235–242 (as in
  `facts-module-5.test.ts`).
- 5.4 Run: after the ▶ presses on the `inc paddle` breakpoint, open the tab: the white beam line is
  a few lines below 250 (measured: "The beam: line 256") while the paddle is redrawn; a note that
  paused, the rest of the map is the last whole frame (T-124). Then back to **Memory**, Step twice
  (row 23 holds only the two wall blocks), Over (seven blocks: paddle and walls), as before.

Verified: `npx vitest run src/course/content.test.ts -t "5\."` passes (28 tests), prettier clean.
The walk needs no change (the tab is not part of completing a lesson). The full checks run with
T-083.

Open: T-141 (interrupt wording in the list).
- 2026-12-13 (orchestrator): merged into `main`; the merged tree is the one the full check run
  passed on in the branch (1753 tests after the Reference fix, lint, typecheck, format:check,
  build, browser smoke, 32 lessons walked with 0 notes). Done.
