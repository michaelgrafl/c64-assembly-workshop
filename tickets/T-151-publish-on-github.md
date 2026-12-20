---
id: T-151
title: Publish the repository on GitHub
status: done
depends: [T-089]
decisions: [ADR-0007]
---

## Goal

The owner asked for the project to be public on GitHub: a clean `main`, a permissive licence and a
README for visitors.

## Scope

- Check that nothing private or copyrighted is in the files or the history.
- A licence, a README that says what the app is and how to run it, including where the ROMs come from.
- Delete the old worktrees and merged branches. Push `main`.

## Acceptance

- `main` is on GitHub and a fresh clone runs with the README's steps.

## Log

- 2026-12-20 (orchestrator): Checked every commit: no ROM image, `.prg` or other binary apart from
  `c64.wasm` and the screenshots was ever committed; no password, token or home path is in the files
  or the history. Added `LICENSE` (MIT, chosen by the orchestrator; the owner asked for "permissive"),
  the README, `license` and `description` in `package.json`. Removed 43 worktrees and 50 merged
  branches (all were ancestors of `main`; two worktrees held only an untracked early scaffold that
  `main` has). No CI workflow: the tests need the ROMs, which must not be downloaded into a public
  build.
- 2026-12-20 (orchestrator): fresh pictures for the README in `docs/readme/`, taken from the built
  app by `scripts/readme-screenshots.mjs`; the course map picture (`docs/progress/T-009-map.png`)
  retaken, since the old one showed modules as not yet written.
- 2026-12-20 (orchestrator): the owner logged `gh` in on this machine. Created
  `michaelgrafl/c64-assembly-workshop` (public, with a description and topics) and pushed `main`.
  GitHub shows the MIT licence, and the README's pictures load.
