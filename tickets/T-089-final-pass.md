---
id: T-089
title: Final pass over the whole course and app
status: done
depends: [T-088, T-078, T-012]
decisions: []
---

## Goal

The application is finished: every lesson works in the browser, the docs match, nothing known is broken.

## Scope

- Walk every lesson and both projects in Chromium with the walk script; read every lesson for
  order (nothing used before it is introduced), tone and broken references to the UI.
- Course map: lesson count, progress, landmarks; review queue has questions from every module.
- `docs/design.md`, `docs/architecture.md`, `README`, `HANDOFF.md` describe the app as it is.
- Performance: the app stays at 100 % speed with every tool tab open (measure in Chromium).
- Fix what is small; file tickets for what is not.

## Acceptance

- A written report in the ticket Log: what was checked, what was fixed, what remains.

## Log

- 2026-12-17: Final report (orchestrator, with two Opus 5.5 subagents for the close reads).

  **Checked, on the branch with everything merged:**
  - `npm test` (1995 tests in 89 files), lint, typecheck, format, build, browser smoke: pass.
  - All 45 lessons walked in Chromium, 0 notes; Pong and Breakout played to the end by scripts.
  - What the Run steps of modules 6 to 9 promise, tried in Chromium: `scripts/try-module-6.mjs` to
    `try-module-9.mjs`, all as the text says.
  - Modules 3 to 10 read in full for order, facts, hints against checks, UI names and tone. Modules
    0 to 2 had their close read in T-030 to T-032 and were only skimmed now.
  - A subagent wrote Breakout from 10.1's brief before seeing the solution. It passed, but for one
    rule that was missing from the brief (now in it).
  - Speed, `scripts/measure-speed.mjs` (Breakout, sound on, each of the eight tabs open in turn):
    99.7 to 100.1 %, 60 paints a second; asked for 400 % it reaches 397 to 401 %.
  - The review queue asks about every module; the map covers every landmark and 45 of the 56
    instructions (tests in `src/course/review.test.ts`).

  **Fixed:**
  - Wrong hints in 3.2, 3.3, 7.2 and 8.4; wrong numbers or facts in 4.1, 5.1 and 6.3; things used
    before they are introduced in 3.6, 4.4 and 6.4; contradictions in 4.5 and 6.2; wrong Recall
    references in 7.1, 7.3, 8.2 and 8.4.
  - Checks that a wrong program passed: 5.2, 5.3, 6.1, 6.5 and 8.5.
  - The map said "written so far" and "not yet" for instructions no lesson teaches; the Reference tab
    said "later" for them. Both now say that the course does without them.
  - `docs/design.md`, `docs/architecture.md`, `docs/raster.md`, `README.md` and `HANDOFF.md` describe
    the app as it is.

  **Remains, all for a person:** listening to the sound (T-138); playing the games by hand for feel;
  a real C64 and NTSC; Firefox and Safari. The Run steps of modules 3 to 5 were compared with the
  code and the UI but have no step-by-step script; the walk completes those lessons. No new tickets.
