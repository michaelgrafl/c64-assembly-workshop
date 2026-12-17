# Decisions

One file per decision: `NNNN-slug.md`, numbered in order. Referred to elsewhere as `ADR-NNNN`.

Format:

```markdown
---
id: ADR-0000
title: Short statement of the decision
status: proposed        # proposed | accepted | superseded by ADR-NNNN | rejected
date: YYYY-MM-DD
decided-by: user | orchestrator | T-NNN (proposal)
---
## Context
## Decision
## Consequences
## Alternatives considered
```

Rules:

- `accepted` decisions are binding. Don't edit their Decision section; supersede them with a new ADR.
- `decided-by: user` means the repo owner chose it. `orchestrator` means it is a default picked to
  keep work moving, which the user may overturn.
- Anyone may add a `proposed` ADR. Only the orchestrator or the user accepts one.

| ADR | Title | Status |
|---|---|---|
| 0001 | No LLM in the app; hints and "Copy for AI chat" instead | accepted |
| 0002 | Static, offline, single-user web app | accepted |
| 0003 | Prewritten lessons, verified by automated tests | accepted |
| 0004 | A real, complete C64 emulator compiled to WebAssembly | accepted (core: ADR-0008) |
| 0005 | Vite, TypeScript, React, CodeMirror 6, Vitest, npm | accepted |
| 0006 | Own assembler with a 64tass-compatible syntax subset | accepted |
| 0007 | Original C64 ROMs, supplied locally, never committed | accepted |
| 0008 | Use floooh/chips as the C64 core, built to WebAssembly with plain clang | accepted |
| 0009 | One C64 in a web worker behind a message protocol; launch via boot snapshot and keyboard buffer | accepted |
| 0010 | Browser smoke tests with Playwright and a project-local headless Chromium | accepted |
| 0011 | Lessons are directories of Markdown with YAML front matter plus .asm files; checks run from a boot snapshot | accepted |
| 0012 | In the app, checks run on a second C64 in a second web worker | accepted |
| 0013 | Progress is one versioned JSON document in localStorage, exported and imported as a file | accepted |
| 0014 | Lesson Markdown is rendered with the marked library | accepted |
| 0015 | The review queue schedules with five Leitner boxes on calendar days, six questions a session | accepted |
| 0016 | Debugger moves, step back and trace live in the worker; history is reverse snapshot diffs | accepted |
| 0017 | A late pass of a loop is reached with one register condition for all breakpoints | accepted |
| 0018 | Exercises have scripted runs with joystick and key input, and state checks can be judged at a frame | accepted |
| 0019 | An exercise is a set of files; the learner's other files are an additive field of progress version 1 | accepted |
| 0021 | A project is a lesson with a brief and milestones; one set of files, tests per milestone | accepted |
| 0025 | A scripted run can set bytes of memory at a frame | accepted |
