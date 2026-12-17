# C64 Assembly Workshop

A browser app that teaches C64 6502 assembly: a course pane, a code editor and a real C64 emulator,
side by side. It is a static single-page app with no backend. See `docs/design.md` for the idea,
`docs/architecture.md` for the module layout and `docs/decisions/` for the decision records.

## Setup

Needs Node 24 and npm 11.

```sh
npm install
npm run fetch-roms   # once: downloads the C64 ROMs into roms/ (gitignored, see ADR-0007)
```

C64 ROM images are not in the repo (ADR-0007). Put them in `roms/`; see `roms/README.md`. The dev
server and `vite preview` serve them from `roms/`, and `npm run build` copies them into `dist/roms/`
(so a build made with ROMs is for your own machine only; see `docs/runtime.md`).

For the browser smoke test, install Playwright's Chromium once, project-locally:
`npm run browser:install`.

## Commands

| Command                | What it does                                        |
| ---------------------- | --------------------------------------------------- |
| `npm run dev`          | Dev server with hot reload (Vite)                   |
| `npm run build`        | Typecheck, then build the static site into `dist/`  |
| `npm run preview`      | Serve the built `dist/` locally                     |
| `npm test`             | Run all tests once (Vitest)                         |
| `npm run test:watch`   | Run tests in watch mode                             |
| `npm run test:browser` | Build, then smoke-test the app in headless Chromium |
| `npm run lint`         | ESLint                                              |
| `npm run typecheck`    | TypeScript, no output                               |
| `npm run format`       | Format with Prettier (`format:check` only checks)   |
| `npm run board`        | Print the ticket board from `tickets/`              |

After a build, `node scripts/walk-lessons.mjs [out-dir]` works through every lesson in Chromium as a
learner would (`WALK_ONLY=6.` walks one module), `node scripts/try-module-<n>.mjs` tries what the Run
steps of a module promise, and `node scripts/measure-speed.mjs` checks that the C64 keeps full speed
with every tool tab open.

## Layout

```
src/
  assembler/   6502 assembler (pure TS, no DOM)
  emulator/    C64 core behind the Machine interface (runs under Node and in a worker)
  runtime/     boot and launch, the web worker that owns the machine, MachineClient
  checks/      check engine (pure TS)
  course/      lesson format, loader, progress, review queue (pure TS)
  reference/   data of the Reference tab (pure TS)
  ui/          React: top bar, the three panes, course map
  main.tsx     browser entry point
content/       lessons and reference solutions
```

## Tests

Tests live next to the code as `*.test.ts(x)`. The default Vitest environment is `node`, so core
modules are tested without a DOM. A UI test opts in to jsdom with this comment on its first line:

```ts
// @vitest-environment jsdom
```

ESLint stops the core modules from importing React or the UI.
