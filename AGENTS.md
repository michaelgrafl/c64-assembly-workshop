# C64 Assembly Workshop

A browser app that teaches C64 6502 assembly: a prewritten course in one pane, a code editor in the
middle, and a real C64 emulator in the third. The learner ends by writing Breakout.

Read these before working:

- `docs/design.md`: what we are building and why.
- `docs/architecture.md`: module layout and the interfaces between modules.
- `docs/decisions/`: decision records (ADRs). Accepted decisions are binding.
- `tickets/`: the work. One file per ticket.
- `design/screenshots/`: the UI mockups (`design/mockups/` has their HTML/CSS).

## Working on a ticket

1. Read the ticket, every ADR it lists, and `docs/architecture.md`.
2. Set `status: in-progress` in the ticket's front matter.
3. Do the work. Stay inside the ticket's scope. If you find other work, add a new ticket file with
   `status: todo` instead of doing it.
4. Before you finish: `npm test` and `npm run build` must pass (once the scaffold exists).
5. Set `status: review`, and append a dated entry to the ticket's `## Log` saying what you did, what
   you verified and how, and what is left open. The orchestrator sets `done` after checking.
6. Commit with a message starting with the ticket id, e.g. `T-003: add expression parser`.

`node scripts/board.mjs` prints the board.

## Decisions

- A choice that constrains other work (a library, a file format, an interface, a rule) gets an ADR in
  `docs/decisions/NNNN-slug.md`. Copy the format of the existing ones.
- You may add an ADR with `status: proposed`. Only the orchestrator or the user sets `accepted`.
- Never edit the decision of an accepted ADR. Write a new one that supersedes it.
- If an accepted ADR blocks you or looks wrong, stop and say so in your report. Don't work around it.

## Rules

- No LLM calls anywhere in the app (ADR-0001). No backend (ADR-0002).
- Never commit C64 ROM images (ADR-0007). They live in `roms/`, which is gitignored.
- Don't install system packages. Project-local tooling (npm packages, a toolchain under a gitignored
  directory) is fine.
- TypeScript strict mode, ES modules, npm. Tests with Vitest, next to the code as `*.test.ts`.
- Every claim about C64 behaviour in code, tests or lesson text must be verified in the emulator or
  against a cited reference, not written from memory.
- Don't push, and don't merge branches. Commit on the branch you were given and report the commit.
