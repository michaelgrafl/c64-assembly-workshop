# Handoff

State of the project as of 2026-12-12, for whoever picks up the orchestration next. Update this file
when the state changes; delete sections that stop being true.

## What this is

A browser app that teaches C64 6502 assembly: course pane, code editor, real C64 emulator. Goal: the
owner (Michael, the only user) ends up writing Breakout. Read `AGENTS.md` first, then
`docs/design.md`, `docs/architecture.md` and `docs/decisions/README.md`.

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

### Lessons learned so far

- **Parallel subagents pick the same ticket and ADR numbers.** Give each a number range in the
  brief (e.g. "new tickets from T-040"), or renumber on merge.
- **Branches cut early conflict badly later.** When a merge has real conflicts in shared UI files
  (`src/ui/Workbench.tsx`, `src/ui/panes/CoursePane.tsx`, `scripts/smoke-browser.mjs`,
  `src/ui/styles/app.css`), delegate an "integrate branch X onto main" task instead of resolving by
  hand: it needs a browser run to verify. Export-list conflicts (`src/*/index.ts`) are a plain
  union and fine to resolve directly.
- **A format change and its consumer built in parallel broke `main`** (quiz-only lesson 0.1 versus
  the course pane). Land format changes before starting the UI that reads them.
- Subagents run without the local 64tass build, so they report "125 skipped". On `main`, with
  `.toolchain/64tass` built, nothing is skipped.
- Chromium for the browser test is installed in `.toolchain/ms-playwright` on this machine. Run
  `npm run test:browser` and the lesson walk on `main` after every UI merge: the walk script broke
  once because a merged branch renamed a button.
- A test that documents a bug ("can stop twice") fails when another ticket fixes the bug. Expected;
  flip the assertion.

## Setup on a fresh clone

```sh
npm install
npm run fetch-roms            # C64 ROMs into roms/ (gitignored, ADR-0007)
sh scripts/build-64tass.sh    # optional: enables the 64tass cross-check tests
npm run browser:install       # optional: Chromium for npm run test:browser
npm run dev
```

Checks: `npm test`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm run format:check`,
`npm run test:browser`.

## State of `main`

**`main` is green and the first slice is complete** (2026-12-12, after merging T-021 and T-006):
981 tests pass with none skipped (local 64tass built), lint, typecheck, format check and build pass,
`npm run test:browser` passes, and `node scripts/walk-lessons.mjs <out-dir>` completes all 13
lessons in Chromium with 0 notes. All of this was run by the orchestrator on `main`.

Done and merged: scaffold (T-001), emulator core floooh/chips as WebAssembly (T-002), assembler with
a 64tass-compatible syntax (T-003, cross-checked against real 64tass in T-013), lesson format and
check engine (T-004), workbench (T-005), debugger with step back (T-006), course pane and progress
storage (T-007), "Copy for AI chat" with the debugger trace (T-008, T-019), course map and review
queue (T-009), 13 lessons for modules 0 to 2 (T-010), live keyboard (T-014), memory-write
highlighting (T-015), exact breakpoints and steps under video-chip stalls (T-016), quiz questions
and quiz-only lessons (T-021).

## In flight when this was written

Two delegated tasks, each in its own worktree. Results arrive in the orchestrating session; if that
session is gone, look for unmerged `t3/*` branches (`git branch --no-merged main`).

| Task                                    | Tickets                                                                                                         | New ticket ids it may use |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Content fixes after the debugger landed | T-030, T-031, T-032                                                                                             | T-040 to T-049            |
| Small fixes                             | T-017, T-018, T-020, T-022, T-023, plus removing the debugger's stall workaround and the `walk/` default folder | T-050 to T-059            |

Both touch different areas (`content/` versus `src/`, `scripts/`), so they should merge cleanly.

## Next steps, in order

1. Merge the two tasks above; re-run all checks including the browser test and the lesson walk.
2. **Ask the owner to work through modules 0 to 2 before building more.** Their experience is the
   real review of the content and the teaching method, and should shape modules 3 to 10.
3. T-011: split the rest into tickets: modules 3 to 10 with the Pong milestone, sprite editor,
   character-set editor, raster / frame-budget view, SID view, `.prg` export, capstone spec.
   Lessons from module 5 on need keyboard or joystick input during check runs, which the lesson
   format does not have yet: land that format change before the content that uses it.
4. T-012: emulator accuracy gaps. None is in the planned curriculum; low priority.

## Open questions for the owner

- **Three decisions were made by the orchestrator as defaults and never confirmed:** the stack
  (ADR-0005), our own assembler with 64tass syntax (ADR-0006), and original ROMs fetched locally
  (ADR-0007). ADR-0008 to 0015 were accepted by the orchestrator on subagent proposals.
- **The mockups' "Reference" tab** (an instruction reference in the course pane) is in no ticket.
- **Content review:** the orchestrator read only lesson 0.3 in full. The owner's own first pass
  through modules 0 to 2 is the real review.

## Things not verified

- Sound: samples arrive at the right rate, but nobody has listened to it.
- Emulator speed on an idle machine. Under load it measured about 3x real time (roughly 170 to 200
  frames per second under Node), so the 400 % speed setting is out of reach on this machine.
- Rebuilding `src/emulator/c64.wasm` from source was done by subagents (byte-identical), not by the
  orchestrator.
- The checksum in `scripts/build-64tass.sh` comes from a subagent's own download; SourceForge
  publishes none.

## Cautions

- `npm run build` copies the ROMs into `dist/`. A build made on this machine must not be published.
- Never commit anything from `roms/` or `.toolchain/`.
- Old worktrees and merged branches under `~/.t3/worktrees/c64programming-course/` have not been
  cleaned up. Ask the owner before deleting them.
