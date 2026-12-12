---
id: T-089
title: Final pass over the whole course and app
status: todo
depends: [T-088, T-078, T-012]
decisions: []
---

## Goal

The application is finished: every lesson works in the browser, the docs match, nothing known is broken.

## Scope

- Walk every lesson and both projects in Chromium with the walk script; read every lesson for
  order (nothing used before it is introduced), tone and broken references to the UI.
- Course map: lesson count, progress, landmarks; review queue has questions from every module.
- `docs/design.md`, `docs/architecture.md`, `README`, `HANDOFF.md` describe the app as it is.
- Performance: the app stays at 100 % speed with every tool tab open (measure in Chromium).
- Fix what is small; file tickets for what is not.

## Acceptance

- A written report in the ticket Log: what was checked, what was fixed, what remains.

## Log
