---
id: T-084
title: Milestone: Pong
status: done
depends: [T-083, T-073]
decisions: [ADR-0003]
---

## Goal

The learner's first complete game, as a project lesson (T-073).

## Scope

A two-paddle Pong: joystick in port 2 against a simple computer paddle (or a second joystick:
decide), ball as a sprite, paddles as sprites or characters, score for both sides, serve after a
point, a winner at a stated score. About 6 milestones, each with scripted tests. Uses only what
modules 0 to 6 taught (no interrupts, no sound). The brief gives the spec and the memory layout
it suggests; the reference solution is multi-file.
Set the milestone module in `src/course/modules.ts`.

## Acceptance

- The harness rules for projects pass for every milestone.
- The reference solution is played in the browser for a whole game by the walk script or the
  smoke test (scripted joystick), and a screenshot is in `docs/progress/`.

## Log

- 2026-12-13 (done by the orchestrator itself; the subagents were stopped by a rate limit):
  - **Decided:** one player against a computer paddle (the course has one learner; no port 1,
    which shares `$DC01` with the keyboard). Paddles are sprites 1 and 2, so the milestone uses
    what module 6 taught. First to 3 points: the last milestone's test needs a whole lost match
    inside ADR-0021's 300 frames, and an idle player has lost 0 : 3 by frame 229; the brief
    invites changing the 3 afterwards.
  - **What is there:** `content/module-6/6.5-pong/`: the brief, seven milestones (court, player,
    serve, bounce, computer, score, win) with scripted tests and hints, the learner's four
    starting files, the library `ball.asm`, `plot.asm`, `field.asm`, and a reference directory
    per milestone (three files each plus the pictures). On the course map the lesson is under
    "Milestone: Pong" (`lessons: ['6.5']` in `src/course/modules.ts`, `src/course/map.ts`); the
    top bar says "Milestone › 6.5 Pong". Conventions in `content/README.md` ("Pong").
  - **Verified:** the project harness passes (every milestone's reference passes its own and
    earlier tests, the one before fails); its test in `content.test.ts` now has 180 s, since
    seven milestones take about 30 s. `src/course/facts-pong.test.ts` (9 tests) measures in the
    emulator what the brief states: the paddles' pixels, where the ball touches them, the Y
    range, the overlap sum, and three matches (idle: 0 : 3 by frame 229; middle hits: no point
    in 4000 frames; bottom-end hits: 3 : 0). Per-frame positions of two scripted runs were
    printed and every timed check has at least 4 frames of margin.
  - **In the browser:** `WALK_ONLY=6.5 node scripts/walk-lessons.mjs --progress-screenshots`:
    the seven milestones pass one after the other, then `scripts/play-pong.mjs` plays a whole
    match: it returns the first serve with the arrow keys, lets go, the computer wins 0 : 3,
    GAME OVER shows, SPACE (fire) starts a new match. 0 notes. Screenshots looked at:
    `docs/progress/T-084-pong-play.png`, `T-084-pong.png`.
  - **Open:** nobody has played it by hand, so how it feels (ball speed, paddle speed, the
    40-frame serve) is untested. The computer never misses a gentle ball, so a rally of middle
    hits does not end; a point needs a hit with a paddle's end. For T-089.
- 2026-12-13 (orchestrator): merged into `main` before the full run, which then failed; fixed on
  `main`: the reference used `bpl`, which no lesson introduces (now `beq` on `dxh` and a loop
  counting up); `AllLessons.test.tsx` and the 64tass comparison in `prg.test.ts` did not know
  project lessons (Pong's final program is byte-identical to 64tass output); and the played
  match could go on for ever, because a paddle left standing can meet a gentle ball again and
  again, so `play-pong.mjs` now keeps the paddle away from the ball after the first return.
  Then on `main`: `npm test` 1768 passed in 83 files, none skipped; lint, typecheck,
  format:check, build pass; browser smoke passed; 33 lessons walked, 0 notes, a whole match
  played (0 : 3). Done.
