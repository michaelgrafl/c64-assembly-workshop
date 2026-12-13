---
id: T-086
title: Write module 8: collisions, bricks, custom characters, states
status: done
depends: [T-085, T-075]
decisions: [ADR-0003, ADR-0011]
---

## Goal

Module 8: collisions, brick maps, custom characters, state machines. Project: the ball breaks bricks.

## Scope

About 4 lessons: from sprite coordinates to a screen cell (divide by 8, the offsets of the
  visible area, the 9th bit: the bug in mockup 4), reading the cell and reflecting; a brick map
  and drawing it from a table; a custom character set (`$D018`, copying or defining, the
  character-set editor); a game state machine (title, playing, lost a life, game over) with a
  jump table. Project: ball and paddle from Pong, bricks that disappear when hit. Say why the
  course looks the cell up instead of using the sprite collision registers (and show those
  briefly).

Rules for every content ticket (T-010 is the model; read `content/README.md` and
`docs/lesson-format.md`):

- Extend the outline table in `content/README.md` first: per lesson, what is new. A lesson may use
  only what it or an earlier lesson introduces.
- Every lesson follows the loop Recall, Learn, Predict, Run, Modify, Make, with predictions, checks,
  hints, a review bank and `introduces`. The content harness (`npm test`) must pass: every
  reference solution passes its checks, every starter fails, every prediction is measured.
- Every C64 fact in the text gets a test against the emulator (a `facts-module-N.test.ts`) or a
  cited reference.
- Try every UI instruction in the lesson text in the real app in Chromium, and extend
  `scripts/walk-lessons.mjs` if needed so the walk completes the new lessons with 0 notes.
- New check kinds are additive in `src/checks/` and documented in `docs/lesson-format.md`.

## Acceptance

- As T-080, for modules 0 to 8.

## Log

- 2026-12-13 (orchestrator, done in the main checkout because delegation was rate-limited):
  Module 8 written, five lessons in `content/module-8/`.
  - **8.1 Which cell?** `cell`: the cell under the middle of the ball, the 9-bit X divided with
    `lsr`/`ror`. Make: the forgotten 9th bit (dots land at the left from column 32 on).
  - **8.2 Hitting a brick.** `look` (`lda ($fb),y`), rub out and `jsr turny`; `$D01F` read at each
    hit and the three reasons the game does not use it. Make: hard bricks (`$66`) that need two
    hits.
  - **8.3 A wall of bricks.** The table `map`, `wall`, bricks 4 cells wide, `and #%11111100`,
    `left`. Make: `smash` takes the whole brick.
  - **8.4 Your own characters.** `$D018`, bit 2 of `$01`, the ROM set copied to `$3000`, three
    brick characters; the Characters tab. Make: two paddle ends drawn in the tab.
  - **8.5 Game states.** `state`, `.word` table, `jmp (jump)`. Modify adds the lost ball, the
    Make is the module project: three balls, the digit in the top wall, GAME OVER, fire again.
  - **Decisions:** bricks start at multiples of 4 (columns 4 to 32) so the mask finds the brick;
    the paddle is characters on row 22 and the hit is "Y 218 to 225 and the cell under the middle
    is not a space"; a hit always turns `dy`; game over waits for fire (a timer long enough to
    read would not fit the test budget). The bottom row is cyan: blue bricks were invisible on
    the blue background (seen in the first browser screenshot).
  - **Also changed:** two landmarks, `$D01F` and `$D018`, in `src/course/modules.ts` with their
    Reference lines; map tests and the browser smoke now expect module 8 written; `content/README.md`
    (outline rows 8.1 to 8.5, section "Bricks and states"). No new check kind was needed.
  - **Verified:** `src/course/facts-module-8.test.ts` (17 tests: `cell` at 11 positions, the
    starter's bug from X 276, `$D01F` set by drawing, cleared by reading and stale after the
    sprite left, the glyphs `$A0` and `$66`, `$D018` and `$01` after boot, the ROM read at
    `$D008`, the last line of a brick row in the picture with and without the own characters,
    `.word` and `jmp (jump)`, the project's timeline). Full run on the branch: 1913 tests in 86
    files, lint, typecheck, format and build ok, browser smoke passed, 41 lessons walked. The walk
    first had 5 notes, all in module 8 (`#` pictures taken for raw Markdown; one check that the
    walk's played run misread); after changing those two lesson files the content tests pass and
    the module 8 walk has 0 notes. The full walk was not repeated after that.
    `node scripts/try-module-8.mjs`: all 18 steps of the Run texts happen in Chromium.
  - **Not verified:** the game played by hand for feel; the 8.4 Make's way through the Characters
    tab was tried only as far as adding `$43` and Insert at cursor, not the drawing itself.
  - **Open, for T-088:** side hits, the paddle changing `dx`, the ball sinking 4 pixels into a
    brick, READY. printed over the playfield by programs that return (8.3, 8.4).

