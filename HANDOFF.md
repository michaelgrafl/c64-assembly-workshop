# Handoff

State of the project as of 2026-12-12, for whoever picks up the orchestration next. Update this file
when the state changes; delete sections that stop being true.

## What this is

A browser app that teaches C64 6502 assembly: course pane, code editor, real C64 emulator. Goal: the
owner (Michael, the only user) ends up writing Breakout. Read `AGENTS.md` first, then
`docs/design.md`, `docs/architecture.md` and `docs/decisions/README.md`.

## Where things stand

**The first slice is complete, `main` is green, and nothing is in flight.** The owner tried the app
("it looks good") and asked for two tickets: T-041 and T-040 were done and merged on 2026-12-12.
They asked for exactly those two, so **ask before starting more work (modules 3 to 10 included).**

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

26 tickets done, 16 decision records accepted, one proposed (ADR-0017).

## Open tickets

| Ticket | What                                                                                              | Note                                                                                                                                              |
| ------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-024  | Editor header overflows when the debugger is paused                                               | Visible at default width. Since T-041 the new `❚▶ Step` button is the part cut off; include it. Small.                                            |
| T-061  | Over on an instruction that is not a `jsr` runs on instead of stopping after it                   | A bug: `docs/debugger.md` says Over behaves like Step there. Found in T-040. Small.                                                               |
| T-060  | "Run to my code" is hidden after the program returned, even if its interrupt handler can reach it | Matters from module 7 (raster interrupts).                                                                                                        |
| T-011  | Split the rest into tickets                                                                       | Modules 3 to 10 with the Pong milestone, sprite editor, character-set editor, raster / frame-budget view, SID view, `.prg` export, capstone spec. |
| T-012  | Emulator accuracy gaps                                                                            | None is in the planned curriculum. Low priority.                                                                                                  |

## Next steps, once the owner says go

1. Ask the owner to confirm ADR-0017 (see the open questions).
2. T-061 and T-024: small, and they affect every lesson that uses the debugger.
3. T-011, then modules 3 to 10. Before content from module 5 on: the lesson format has no keyboard
   or joystick input during check runs. Land that format change, and its support in the course pane,
   before the lessons that use it.
4. The game tools (sprite editor and so on) before the modules that need them (module 6 on).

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
  ("new tickets use T-060 to T-069"). Next free numbers: tickets from T-062, ADR-0018.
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

- **ADR-0017 (one register condition for all breakpoints) is `proposed`.** It is implemented and
  merged (T-040); the owner was told they can have a say before it is accepted. Asked on 2026-12-12.
- **Three decisions were made by the orchestrator as defaults and never confirmed:** the stack
  (ADR-0005), our own assembler with 64tass syntax (ADR-0006), and original ROMs fetched locally
  (ADR-0007). ADR-0008 to 0016 were accepted by the orchestrator on subagent proposals.
- **The mockups' "Reference" tab** (an instruction reference in the course pane) is in no ticket.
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
