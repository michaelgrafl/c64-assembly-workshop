---
id: ADR-0002
title: Static, offline, single-user web app
status: accepted
date: 2026-12-12
decided-by: user
---
## Context
One learner uses the app. Nothing needs a server once ADR-0001 removes the LLM.

## Decision
The app is a static site. No backend, no accounts. Progress, notes and the learner's code are stored
in the browser (IndexedDB or localStorage), with export and import to a file.

## Consequences
- Can be opened from a local dev server or any static host.
- Losing browser storage loses progress, hence export/import.

## Alternatives considered
A local server storing progress as files in the repo: nicer for backups, but needs a process running.
