---
id: ADR-0010
title: Browser smoke tests with Playwright and a project-local headless Chromium
status: accepted
date: 2026-12-12
decided-by: T-005 (proposal)
---
## Context
Workers, WebAssembly loading, canvas drawing, audio and keyboard handling only show up in a real
browser; jsdom has none of them. System packages may not be installed. The preview browser tool
could not take screenshots on the development machine.

## Decision
Browser tests are Node scripts that use the `playwright` library (dev dependency) with Playwright's
`chromium-headless-shell`, installed into `.toolchain/ms-playwright` (gitignored) by
`npm run browser:install`. They run against `vite preview` (or the dev server) started from the
script. They are not part of `npm test`; `npm run test:browser` runs the workbench smoke test.

## Consequences
- One extra download (about 300 MB with its ffmpeg) before browser tests can run; no system packages.
- Component tests stay in Vitest with jsdom; only behaviour that needs a browser goes into the
  smoke script.

## Alternatives considered
- `@playwright/test` runner: more structure, but a second test runner next to Vitest.
- Vitest browser mode: needs a provider (Playwright again) and runs component tests, not the whole
  built app.
- Headless Firefox `--screenshot`: works for screenshots but cannot click or type.
