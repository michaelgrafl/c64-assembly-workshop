# Handoff

State of the project as of 2026-12-20, for whoever picks it up next. Update this file when the state
changes; delete sections that stop being true.

## What this is

A browser app that teaches C64 6502 assembly: course pane, code editor, real C64 emulator. Goal: the
owner (Michael, the only user) ends up writing Breakout. Read `AGENTS.md` first, then
`docs/design.md`, `docs/architecture.md` and `docs/decisions/README.md`.

## Where things stand

**The application is finished as designed:** 45 lessons in modules 0 to 10, two of them projects (Pong,
6.5, and Breakout, 10.1), and every tool in `docs/design.md`. `node scripts/board.mjs` prints the
tickets. Open: only T-138 (a person listens to the sound).

The report of the final pass is in the Log of `tickets/T-089-*.md`: what was checked, how, and what
was not.

**Published on 2026-12-20** at the owner's request: `main` is on GitHub as the public repository
`michaelgrafl/c64-assembly-workshop` (remote `origin`, over SSH), under the MIT licence, with a README
written for visitors (T-151). The old worktrees and their merged `t3/*` branches were deleted the same
day. `gh` on this machine has no working login (its token is in a locked keyring), so repository
settings are changed from the owner's own machine. There is no CI: the tests need the ROMs.

**The owner said on 2026-12-12: keep going until the application is finished, no further
questions, the orchestrator makes all decisions.** This never covered destructive or outward-facing
actions (pushing, publishing a build): those wait for the owner, each time.

Last full check run, 2026-12-17, before the merge of T-089: 1995 tests in 89 files, lint, typecheck,
format, build and the browser smoke test pass; 45 lessons walked with 0 notes; the C64 stays at 100 %
speed with every tool tab open (`node scripts/measure-speed.mjs`).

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
  ("new tickets use T-060 to T-069"). Next free numbers: tickets from T-151, ADR-0026.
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
- Every UI branch adds a line to `scripts/smoke-browser.mjs`, and tools add CSS at the end of
  `app.css`, so merges conflict there: resolve as a union (for `app.css`, take one side's file and
  append the other side's added block; git interleaves them badly).
- Run the full checks on a branch before merging it, in the background: they take several minutes,
  and more than 10 with other agents running. Rerun a timed-out test alone before believing it.
- When writing content: the conventions, the memory map of each game and the library files are in
  `content/README.md`. Code blocks in lesson text stay under about 37 characters wide.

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

VICE, for trying an exported `.prg` on a second emulator, can be built under `.toolchain/vice`
without system packages (headless UI). Version 3.9 crashes when its log goes to a pipe: start it
with `+logcolorize`. T-088's Log says how Breakout was driven in it.

## Open questions for the owner

- **Three decisions were made by the orchestrator as defaults and never confirmed:** the stack
  (ADR-0005), our own assembler with 64tass syntax (ADR-0006), and original ROMs fetched locally
  (ADR-0007). ADR-0008 to 0016 were accepted by the orchestrator on subagent proposals.

## Things not verified

- **By a person:** nobody has worked through the course by hand, or played Pong, the module 8 game
  and Breakout for feel. Scripts completed every lesson and played the games in Chromium.
- **Sound:** samples arrive at the right rate and the pitches measure right; nobody has listened
  (T-138).
- **Real hardware:** `breakout.prg` runs in VICE 3.9 (PAL). It has not been tried on a real C64, nor
  on an NTSC machine.
- **Browsers:** only Chromium is tested by scripts. Firefox and Safari are untried.
- The checksum in `scripts/build-64tass.sh` comes from a subagent's own download; SourceForge
  publishes none.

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
- Known emulator differences from a real PAL C64 are listed in `content/README.md`, "What the
  emulator does not do".

## Cautions

- `npm run build` copies the ROMs into `dist/`. A build made on this machine must not be published.
- Never commit anything from `roms/` or `.toolchain/`.
