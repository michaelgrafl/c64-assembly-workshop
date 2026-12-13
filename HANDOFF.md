# Handoff

State of the project as of 2026-12-12, for whoever picks up the orchestration next. Update this file
when the state changes; delete sections that stop being true.

## What this is

A browser app that teaches C64 6502 assembly: course pane, code editor, real C64 emulator. Goal: the
owner (Michael, the only user) ends up writing Breakout. Read `AGENTS.md` first, then
`docs/design.md`, `docs/architecture.md` and `docs/decisions/README.md`.

## Where things stand

**The owner said on 2026-12-12: keep going until the application is finished, no further
questions, the orchestrator makes all decisions.** So: pick tickets, accept ADRs, merge, continue.
This does not cover destructive or outward-facing actions (deleting the old worktrees, pushing,
publishing a build): leave those alone.

The first slice (modules 0 to 2) is complete and the owner tried it ("it looks good"). The rest is
split into tickets T-070 to T-089 (T-011). See "The plan" below for the order and what is running.

On `main` (the merge of T-040 and this file's commit), all run by the orchestrator:

- `npm test`: 1012 tests pass, none skipped (with the local 64tass built).
- `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run build`: pass.
- `npm run test:browser`: passes.
- `node scripts/walk-lessons.mjs <out-dir>`: completes all 13 lessons in Chromium, 0 notes.

What exists:

- **Emulator:** floooh/chips compiled to WebAssembly (92 KB), behind `Machine` (T-002). Live
  keyboard (T-014), write tracking (T-015), exact steps and breakpoints under video-chip stalls
  (T-016), paused picture drawn from current memory with a "Show the beam" switch (T-022).
- **Assembler:** our own, syntax a subset of 64tass (T-003), byte-for-byte cross-checked against
  real 64tass on 82 accepted programs and 42 rejected constructs (T-013).
- **Workbench:** editor with address/bytes gutter, Assemble & run, C64 in a web worker, registers,
  memory, watch, stack (T-005).
- **Debugger:** breakpoints, Step, Over, Back (up to 1000 moves or 16 MB), "Run to my code", paused
  note, trace, per-line cycle counts (T-006). "Assemble & step" (the `❚▶ Step` button) starts the
  program paused on its first instruction, and "To rts" runs to its final `rts` (T-041). One
  condition for all breakpoints, e.g. `x = $27`, in the field under the C64's buttons (T-040).
- **Course:** lesson format and check engine (T-004), course pane with predictions, checks on a
  second hidden C64, hints, solution unlock, quizzes, notes, progress in localStorage with
  export/import (T-007, T-021), course map and Leitner review queue (T-009), "Copy for AI chat" with
  the debugger trace (T-008, T-019).
- **Content:** 13 lessons, modules 0 to 2 (T-010), with every debugger instruction tried against the
  real app and rewritten (T-030 to T-032).

27 tickets done, 17 decision records accepted.

## The plan

`node scripts/board.mjs` is the truth for status. Content modules run one after the other (each
builds on the last and they share `content/README.md`, `src/course/modules.ts`, `src/checks/`);
platform tickets run beside them when their files are disjoint.

| Wave | Tickets                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------ |
| 1    | T-061 (Over bug), T-024 (header overflow), T-080 (module 3), T-070 (scripted input, checks at a frame) |
| 2    | T-081 (module 4), T-079 (tabs in the C64 pane), T-071 (multi-file), T-060 (Run to my code and IRQs)    |
| 3    | T-082 (module 5), T-074 (sprite editor), T-076 (raster view), T-073 (project lessons)                  |
| 4    | T-083 (module 6), T-075 (character-set editor), T-077 (sound, SID view), T-072 (`.prg` export)         |
| 5    | T-084 (Pong), T-078 (Reference tab), T-012 (accuracy gaps)                                             |
| 6    | T-085, T-086, T-087 (modules 7 to 9), one after the other                                              |
| 7    | T-088 (Breakout), then T-089 (final pass)                                                              |

**Done since the plan was written (2026-12-12):** T-061, T-024, T-070 (ADR-0018), T-079, T-060,
T-072, T-095, T-071 (ADR-0019), T-090, T-066, T-073 (ADR-0021), T-100, T-116, T-114, T-115, the
tools T-074 (sprite editor), T-076 (raster view, frame budget), T-075 (character-set editor), T-109
(Out), and the content T-080, T-081, T-082 (modules 3, 4, 5: 28 lessons on `main`).

Also done since: T-077 (sound on request, the SID view; no ADR-0024 was needed), T-078 (Reference
tab), T-121 and T-064, T-083 with T-127 (module 6: 32 lessons on `main`).

**In flight:** nothing. On 2026-12-12 the four running subagents stopped on the weekly rate limit
of the owner's Claude account (it resets on 2026-12-14 at 10:00, Europe/Vienna). The orchestrator
finished their branches itself (T-078 and T-083 were written but not committed or logged; T-012 had
not started). Until the limit resets, the orchestrator does the tickets itself, one at a time.

Done since: T-084 (Pong, lesson 6.5, a project of seven milestones; the walk plays a whole match).

T-085 (module 7: interrupts; a new `picture` check kind for raster splits;
`scripts/try-module-7.mjs` tries the Run steps in Chromium).

T-086 (module 8: collisions by reading the screen cell, a wall from a table, own characters, a
state machine; the project is a ball, a paddle and bricks with three lives;
`scripts/try-module-8.mjs` tries the Run steps in Chromium; notes for the capstone are in
`content/README.md`, "Bricks and states").

T-141, T-012, T-124 (the Raster list names an interrupt by its cause; colour RAM keeps 4 bits and
reads its upper nibble as 1s, with lessons 1.4 and 3.4 changed to say so; the Raster tab shows the
frame in progress while paused and counts sprite fetches apart from bad lines; `c64.wasm` was
rebuilt with `sh tools/emulator/build.sh`). What the core still does not do is in
`content/README.md`, "What the emulator does not do". ADR-0025 was reserved for T-012 and not used.

T-087 (module 9: one voice, the envelope, a sound effects driver; the project adds bounce, brick
and lost-ball sounds to the module 8 game; a new `sid` check kind and `sid` prediction measures;
`scripts/try-module-9.mjs` tries the Run steps in Chromium; notes for the capstone are in
`content/README.md`, "Sound"). The app's sound is off until the learner switches it on, and
lesson 9.1 says so.

**Next:** T-088 (the capstone; start from the 9.3 project and its library files, which report
hits in the carry flag), T-089. Not yet done by anyone: the Run steps' prose of module 6 tried by
hand in the browser, Pong and the module 8 game played by hand for feel (T-089), and the module 9
effects listened to (T-138).

Notes for whoever writes later content: `plot` uses `$02` and `$FB`-`$FD`, only `$FE` is free in
zero page (see `content/README.md`); code blocks in lesson text must stay under about 37 characters
wide; ADR-0020 and ADR-0022 were reserved and not used.

Every UI branch adds a line to `scripts/smoke-browser.mjs`, and tools add CSS at the end of
`app.css`, so merges conflict there: resolve as a union (for `app.css`, take one side's file and
append the other side's added block; git interleaves them badly). With several agents running the full check run takes more than 10 minutes and a long test can
time out: run it in the background, and rerun a timed-out test alone before believing it. On `main`
now: 1977 tests, 44 lessons walked with 0 notes, all checks green. Run the full checks on a
branch before merging it: Pong was merged first and broke three tests on `main` for an hour.

## How the work is run

- The orchestrator (the main session) writes tickets and decision records, delegates each ticket to
  a subagent, reviews and merges the result, and reports to the owner. The owner asked for
  **Claude Opus 5.5 at medium effort** as subagents, started through the T3 Code `delegate_task`
  tool (`providerInstanceId: claudeAgent`, `model: claude-opus-5-5`, `options: { effort: medium }`),
  each in its own worktree (`isolation: worktree`).
- Subagents commit on their own branch and never merge. The orchestrator merges into `main` with
  `git merge --no-ff`, runs the checks, sets the ticket to `done` with a Log entry, and accepts
  proposed ADRs.
- A brief must tell the subagent what is running in parallel and which files to stay out of.
- `node scripts/board.mjs` prints the ticket board.

### Lessons learned

- **Parallel subagents pick the same ticket and ADR numbers.** Give each a range in the brief
  ("new tickets use T-060 to T-069"). Next free numbers: tickets from T-151, ADR-0025.
- **Branches cut early conflict badly later.** When a merge has real conflicts in shared UI files
  (`src/ui/Workbench.tsx`, `src/ui/panes/CoursePane.tsx`, `scripts/smoke-browser.mjs`,
  `src/ui/styles/app.css`), delegate an "integrate branch X onto main" task: it needs a browser run
  to verify. Export-list conflicts (`src/*/index.ts`) are a plain union. Better: run fewer UI
  tickets in parallel (five at once was too many) and merge each before starting the next that
  touches the same files. T-041 and T-040 were run one after the other this way and both merged
  without conflicts.
- **A format change and its consumer built in parallel broke `main`** (quiz-only lesson 0.1 versus
  the course pane). Land format changes before starting the UI that reads them.
- **Run the browser test and the lesson walk on `main` after every UI merge.** Chromium is in
  `.toolchain/ms-playwright` on this machine. The walk script broke once because a merged branch
  renamed a button.
- A test that documents a bug fails when another ticket fixes the bug. Expected; flip the assertion.
- Subagents without the local 64tass build report "125 skipped". On `main` nothing is skipped.
- Lesson text written before a feature exists is a guess. Have the author try every UI instruction
  in the real app.

## Setup on a fresh clone

```sh
npm install
npm run fetch-roms            # C64 ROMs into roms/ (gitignored, ADR-0007)
sh scripts/build-64tass.sh    # optional: enables the 64tass cross-check tests
npm run browser:install       # optional: Chromium for npm run test:browser
npm run dev
```

Checks: `npm test`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm run format:check`,
`npm run test:browser`, `node scripts/walk-lessons.mjs`.

## Open questions for the owner

- **Three decisions were made by the orchestrator as defaults and never confirmed:** the stack
  (ADR-0005), our own assembler with 64tass syntax (ADR-0006), and original ROMs fetched locally
  (ADR-0007). ADR-0008 to 0016 were accepted by the orchestrator on subagent proposals.
- **Old worktrees:** 19 worktrees and their merged `t3/*` branches under
  `~/.t3/worktrees/c64programming-course/` have not been cleaned up. Every branch is merged into
  `main`. Ask the owner before deleting them.

## Things not verified

- **Content:** the orchestrator read only lesson 0.3 in full. Subagents completed every lesson in a
  browser and one did a close read, but no human has worked through the course.
- **Sound:** samples arrive at the right rate; nobody has listened to it.
- **Emulator speed on an idle machine.** Under load it measured about 3x real time (roughly 170 to
  200 frames per second under Node), so the 400 % speed setting is out of reach here. The paused
  picture costs about 4.3 ms per step, measured under Node, not in the browser.
- Rebuilding `src/emulator/c64.wasm` from source was done by subagents (byte-identical before their
  changes), not by the orchestrator.
- The checksum in `scripts/build-64tass.sh` comes from a subagent's own download; SourceForge
  publishes none.
- `docs/progress/T-022-paused-picture.png` was taken before the last fixes on its branch, so it
  still shows the old byte count and check wording.

## Known behaviour worth knowing

- A lesson program finishes within one frame and returns to BASIC. To debug it: press `❚▶ Step`
  (Assemble & step), or set a breakpoint in the gutter and then Assemble & run. Step after a plain
  run walks through the KERNAL.
- The breakpoint condition applies to every breakpoint, is emptied when the learner moves to another
  exercise, and is not saved. Assemble & step has no keyboard shortcut.
- While the C64 runs, registers and memory refresh 10 times a second (T-023); while paused they are
  exact and immediate.
- While paused, the picture is drawn from memory as it is now. A program that changes video
  registers mid-frame (raster splits, module 7) shows the current values across the whole screen;
  "Show the beam" shows what the C64 has really drawn.
- CTRL+1 to 8 colour codes cannot be typed: the browser keeps Ctrl combinations.
- Known emulator differences from a real PAL C64 are listed in T-012.

## Cautions

- `npm run build` copies the ROMs into `dist/`. A build made on this machine must not be published.
- Never commit anything from `roms/` or `.toolchain/`.
