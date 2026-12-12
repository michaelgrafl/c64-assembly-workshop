---
id: T-023
title: smoke-browser.mjs --dev times out before the C64 runs
status: todo
depends: [T-005]
decisions: [ADR-0010]
---
## Goal
`node scripts/smoke-browser.mjs --dev` works against the Vite dev server, as its usage line says.

## Scope
- Found in T-006: with `--dev` the test times out waiting for "running" (and the page's main
  thread is busy enough that Playwright cannot take a screenshot). The same happens on commit
  7935a7e (before T-006), so it is not caused by the debugger. `npm run test:browser` (built app
  under `vite preview`) is not affected.
- Find out why (dependency pre-bundling reload, React dev mode cost at 50 statuses per second, …)
  and fix it or drop the option.

## Acceptance
- `node scripts/smoke-browser.mjs --dev` passes.

## Log
