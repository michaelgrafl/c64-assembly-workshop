---
id: T-001
title: Scaffold the app and the three-pane shell
status: done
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

### 2026-12-12: scaffold done
- Vite 8 + React 19 + TypeScript 6 (strict, single `tsconfig.json`, `noEmit`), Vitest 5, ESLint 10
  (flat config, typescript-eslint, react-hooks, prettier), Prettier. Scripts: `dev`, `build`,
  `preview`, `test`, `test:watch`, `lint`, `typecheck`, `format`, `format:check`, `board`.
- Vitest default environment is `node`; UI tests opt in with `// @vitest-environment jsdom`. Tests
  are found as `src/**/*.test.{ts,tsx}`.
- Module dirs `src/{assembler,emulator,checks,course,ui}` with `index.ts`, plus `content/`.
  `assembler` and `emulator` hold only a one-line placeholder (T-002/T-003 replace them). ESLint
  forbids React and UI imports in the four core modules.
- Design tokens from `design/mockups/shared.css` ported to `src/ui/styles/tokens.css` (plus named
  tokens for the colours the mockup inlines); layout and component classes to
  `src/ui/styles/app.css`, keeping the mockup class names. Sizes are fluid instead of a fixed
  1440×900 page.
- Shell: top bar, three panes (Course, Editor, C64) with placeholder content, two splitters (drag,
  arrow keys, double-click resets; widths clamped and kept in localStorage), and a hash route
  `#/map` for a course-map placeholder. The course pane's "Tutor" tab is "Hints" (ADR-0001).
- Tests: `src/core-modules.test.ts` imports the four core modules under Node and asserts there is no
  `window`/`document`; `src/ui/App.test.tsx` (jsdom) renders the shell, the map route, the hash
  parser and the width clamping.

Verified: after `rm -rf node_modules dist`, `npm install && npm test && npm run build && npm run lint
&& npm run typecheck` all pass (14 tests), and `npm run format:check` passes. Ran `vite` and checked
the page in the T3 preview browser at 1440×900 via DOM measurements: top bar 48 px, panes
410/534/496 px, C64 frame 460 px with a 400×250 screen at the mockup's position, output bar at
y=864, all matching `design/mockups/1-lesson.html`. Keyboard resize, pointer drag, double-click
reset, localStorage persistence and `#/map` ↔ `#/` worked. The preview could not produce a
screenshot, so I did not compare the page visually by eye.

Open: narrow-viewport behaviour is only unit-tested (`clampWidths`), not seen in a browser.
`scripts/board.mjs` is excluded from Prettier rather than reformatted. No web fonts are bundled;
like the mockups, the app uses the system font stack.

### 2026-12-12 orchestrator
Checked on main: `npm test` (14 passed), `npm run build` and `npm run lint` pass. Screenshot of the built app at 1440x900 matches the mockup layout: `docs/progress/T-001-shell.png`. Narrow-window behaviour not checked. Done.
