---
id: ADR-0005
title: Vite, TypeScript, React, CodeMirror 6, Vitest, npm
status: accepted
date: 2026-12-12
decided-by: orchestrator
---
## Context
We need a static SPA with a code editor, and core modules that also run under Node for tests.

## Decision
- Build: Vite. Language: TypeScript, strict. Package manager: npm.
- UI: React. Editor: CodeMirror 6. Styling: plain CSS with the tokens from `design/mockups/shared.css`.
- Tests: Vitest, colocated `*.test.ts`. Lint and format: ESLint and Prettier.

## Consequences
- Core modules (`assembler`, `emulator`, `checks`, `course`) must not import React or touch the DOM.

## Alternatives considered
Svelte or vanilla TS: smaller, but React is the most widely known, which matters when many agents
write the code. Monaco: heavier than CodeMirror and harder to customise for a small language.
