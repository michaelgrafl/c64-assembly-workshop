# Tickets

One file per ticket: `T-NNN-slug.md`. `node scripts/board.mjs` prints the board.

```markdown
---
id: T-000
title: Short imperative title
status: todo            # todo | in-progress | review | done | blocked
depends: []             # ticket ids that must be done first
decisions: []           # ADRs to read first
---
## Goal
## Scope
## Acceptance
## Log
```

- The assignee sets `in-progress`, then `review` with a `## Log` entry. The orchestrator sets `done`.
- `blocked` needs a Log entry saying on what.
- Found more work? Add a ticket, don't widen the one you are on.
- Ids are never reused. Take the next free number.
