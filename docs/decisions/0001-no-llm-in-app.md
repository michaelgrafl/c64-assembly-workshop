---
id: ADR-0001
title: No LLM in the app; hints and "Copy for AI chat" instead
status: accepted
date: 2026-12-12
decided-by: user
---
## Context
The first design had a built-in LLM tutor. The course is prewritten and checks are deterministic, so
the tutor's only job was explaining failures.

## Decision
The app makes no LLM calls. Feedback comes from deterministic checks and prewritten hints. A "Copy
for AI chat" button exports the lesson, code, results and machine state as Markdown for pasting into
any chat.

## Consequences
- No server, no API key, works offline.
- Hints and reference solutions must be authored with every exercise.
- The review queue is rule-based; it cannot generate new questions.

## Alternatives considered
Built-in tutor through a local proxy server: more moving parts for little gain.
