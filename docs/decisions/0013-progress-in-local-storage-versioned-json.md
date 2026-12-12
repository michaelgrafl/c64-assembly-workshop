---
id: ADR-0013
title: Progress is one versioned JSON document in localStorage, exported and imported as a file
status: proposed
date: 2026-12-12
decided-by: T-007 (proposal)
---
## Context
ADR-0002 keeps the learner's progress, code and notes in the browser (IndexedDB or localStorage)
with export and import. Later tickets add to it: the review queue and the course map (T-009), maybe
statistics. The data is small: a few kilobytes of code and notes per lesson, about 42 lessons.

## Decision
- All progress is one JSON document, `Progress` in `src/course/progress.ts`, with a `version`
  number. It is saved under the localStorage key `c64-workshop.progress` after every change.
  Shape and rules: `docs/progress-format.md`.
- The state is changed only through pure functions in `src/course/progress.ts`; `ProgressStore`
  (`src/course/store.ts`) saves it through a two-method storage adapter (`getItem`, `setItem`), so
  all of it is unit-tested under Node.
- Export writes the same document plus a `format` marker and the export time to a `.json` file;
  import validates it (`parseProgress`) and replaces the progress after a confirmation.
- Extending: new optional fields keep the version. A change old data cannot satisfy bumps
  `PROGRESS_VERSION` and adds a step to `migrate`. Data from a newer version is refused, never
  silently truncated. Unreadable data found at start-up is kept under another key, not overwritten.

## Consequences
- Synchronous reads and writes; no async storage layer in the UI.
- localStorage holds about 5 MB per origin, far more than needed. If progress ever outgrows it,
  IndexedDB needs a new ADR.
- Progress lives per origin: the dev server and `vite preview` on another port have separate
  progress. Export/import moves it.

## Alternatives considered
- IndexedDB: more room and structured storage, but asynchronous and more code for no need yet.
- One key per lesson: smaller writes, but export, import and versioning get harder.
