---
id: T-023
title: smoke-browser.mjs --dev times out before the C64 runs
status: done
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

### 2026-12-12 (small-fixes agent)

**Cause.** Not a reload or pre-bundling problem: with a cold Vite cache (`cacheDir` in a fresh
directory) the page loads, boots and runs normally. The failure is intermittent (here 1 of 3
runs, the first in a fresh worktree; it timed out on the Assemble & run click after "done
scrolling", i.e. the page's main thread did not answer). Profiled with the Chrome DevTools
protocol over 5 s of lesson 2.3 running: under the dev server the main thread was **86 %** busy,
most of it in React's development `jsxDEV` (it creates a `console.createTask` per element), because
the whole workbench re-rendered for each of the ~50 statuses a second. Any extra load on the
machine then starves Playwright's input events.

**Fix.** `src/ui/machine/statusThrottle.ts`: while the C64 runs, the React views get at most 10
statuses a second (the latest one, never lost); a paused machine's statuses, and the first one
after a pause, go through at once, so the debugger views are never behind after a move. The screen
still draws every frame (it listens to frames directly). Measured over 5 s running: dev server
86 % → 49-53 % main-thread busy; built app 15 % with the throttle.

**Verified.** `statusThrottle.test.ts` (rate, latest kept, paused at once, waiting running status
dropped by a pause); `node scripts/smoke-browser.mjs --dev` passed 4 times in a row with the throttle, once while
`npx vitest run` loaded all cores (without it: 2 of 3 runs passed, on an otherwise idle machine). `npm run test:browser` passes. docs/runtime.md updated.

**Open.** The dev build stays slower (React dev mode); the option is kept, not dropped.

### 2026-12-12 orchestrator
Merged to main without conflicts. On main: 994 tests pass with none skipped, lint, typecheck, format check pass, `npm run test:browser` passes and the lesson walk completes all 13 lessons with 0 notes. Done.
