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
- The orchestrator has not been running the Playwright browser test on `main` (it needs
  `npm run browser:install`, about 300 MB into `.toolchain/`). Do this once the integrations below
  land, before calling the first slice done.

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

## State of `main` (commit 2282ac2)

**`main` crashes on start**: the app opens lesson 0.1, a quiz-only lesson, and the course pane
throws "lesson 0.1 has no exercise". Two tests in `src/ui/App.test.tsx` fail for that reason; the
other 920 pass, and lint, typecheck, format check and build pass. The fix is T-021, finished on its
branch and being integrated (below).

Done and merged: scaffold (T-001), emulator core floooh/chips as WebAssembly (T-002), assembler with
a 64tass-compatible syntax (T-003, cross-checked against real 64tass in T-013), lesson format and
check engine (T-004), workbench (T-005), course pane and progress storage (T-007), "Copy for AI
chat" (T-008), course map and review queue (T-009), 13 lessons for modules 0 to 2 (T-010), live
keyboard (T-014), memory-write highlighting (T-015), exact breakpoints and steps under video-chip
stalls (T-016).

## In flight when this was written

Two delegated integration tasks were running. Their results arrive in the orchestrating session; if
that session is gone, look at the branches:

| Task                              | Branch (worktree under `~/.t3/worktrees/c64programming-course/`)                       | What to do when it is finished                                                                                                                                                                                                                          |
| --------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Integrate T-021 (quiz, crash fix) | `t3/merge-lesson-quiz-progress`, merging `t3/lesson-quiz-progress` (7a022bb)           | Merge into `main` first: it makes `main` green. Then set T-021 to `done`.                                                                                                                                                                               |
| Integrate T-006 (debugger)        | `t3/integrate-debugger-workbench`, merging `t3/implement-debugger-workbench` (9442f73) | Merge into `main` second. Expect a small conflict with the T-021 integration in `src/ui/Workbench.tsx` and `scripts/smoke-browser.mjs`. It renumbers the debugger's ADR to 0016 and its tickets to T-022 / T-023. Accept ADR-0016, set T-006 to `done`. |

If a branch shows no merge commit, the task did not finish: start it again with the same brief
(the briefs are summarised in the ticket Logs).

Both were started before T-016 landed on `main`; T-016 touches only the emulator and
`src/checks/runner.ts`, so no conflict is expected. The debugger keeps its own workaround for the
T-016 bug in `src/runtime/`; it should now be harmless and can be removed in a follow-up.

## Next steps, in order

1. Land the two integrations. Then run everything on `main`, including `npm run test:browser` and
   `node scripts/walk-lessons.mjs` (completes all 13 lessons in Chromium; arrives with T-021).
2. Content fixes found by walking the lessons (tickets arrive with T-021): **T-030** (about ten
   places tell the learner to step or set a breakpoint, written before the debugger existed; check
   each against how the debugger really behaves), **T-031** (lesson 0.2 asks about a register box
   that shows BASIC's values after the run), **T-032** (smaller items).
3. Small open tickets: T-017 (export diagnostic codes), T-018 (summary line counts the BASIC stub),
   T-019 (debugger trace in the AI export), T-020 (colour names in check messages), T-022 (C64
   picture only partly drawn while paused), T-023 (smoke test `--dev` times out).
4. T-011: split the rest into tickets: modules 3 to 10 with the Pong milestone, sprite editor,
   character-set editor, raster / frame-budget view, SID view, `.prg` export, capstone spec.
5. T-012: emulator accuracy gaps. None is in the planned curriculum; low priority.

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
