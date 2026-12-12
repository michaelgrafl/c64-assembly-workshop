---
id: T-001
title: Scaffold the app and the three-pane shell
status: todo
depends: []
decisions: [ADR-0002, ADR-0005]
---
## Goal
A buildable, testable project skeleton with the empty three-pane layout from the mockups.

## Scope
- Vite + React + TypeScript (strict), npm, Vitest, ESLint, Prettier. Scripts: `dev`, `build`,
  `test`, `lint`, `typecheck`, `board`.
- Directory layout from `docs/architecture.md`, each module with an `index.ts` placeholder.
- Port the design tokens and layout from `design/mockups/shared.css` into the app's CSS.
- App shell: top bar and three resizable panes (Course, Editor, C64) with placeholder content, plus
  a route for the course map. No real functionality.
- A `README.md` with setup and the common commands.

## Acceptance
- `npm install && npm test && npm run build && npm run lint && npm run typecheck` all pass.
- `npm run dev` shows the three-pane shell, visually close to `design/screenshots/1-lesson.png`.
- A test proves that core modules can be imported under Node without a DOM.

## Log
