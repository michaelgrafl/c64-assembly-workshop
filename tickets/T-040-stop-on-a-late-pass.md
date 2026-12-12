---
id: T-040
title: Stop on a late pass of a loop without pressing Run dozens of times
status: done
depends: [T-006]
decisions: [ADR-0016, ADR-0017]
---
## Goal
A learner can look at the last pass of a 40-pass loop (or pass 26 of 26) in a few clicks.

## Scope
Found in T-030. Lessons 2.2 (Make), 2.3 (Run) and 2.4 (Make) are about what happens on a loop's
last pass. Today a breakpoint stops on every pass, so reaching the last pass of `row.asm` (2.3)
takes 39 presses of ▶, and Back cannot help: it cannot undo the Assemble & run or Run that led to
the stop. The lessons work around it (a breakpoint on `rts` shows the state after the loop; a
breakpoint inside the loop shows the first pass, "and every pass is the same"), but a learner who
wants to see the last pass itself has no good way.

Options, to choose from in an ADR or the ticket:
- A breakpoint condition (e.g. "X = $27"), or a hit count ("stop on the 40th time").
- Back works after a run that stopped at a breakpoint (the run recorded as one move, or a
  snapshot kept at each breakpoint stop), so "breakpoint on `rts`, then Back" reaches the last pass.

## Acceptance
- In lesson 2.3's Run step, a learner can stop with X = `$27` at `sta $0400,x` in at most three
  actions after setting the breakpoint. Checked in the browser smoke test.

## Log

### 2026-12-12 (implementation)

Chose a breakpoint condition: one field, **Stop at breakpoints only when** `[x = $27]`, under the
C64's transport buttons, applying to every breakpoint (ADR-0017, proposed, with the alternatives:
hit count, per-breakpoint conditions, Back across a run, an expression language).

Done:

- `src/runtime/condition.ts`: `parseCondition` (A, X or Y; `=`, `<>`, `<`, `>`, `<=`, `>=`, also
  `==`, `!=`; `$hex`, decimal or `%binary` up to $FF; plain error messages), `conditionHolds`,
  `formatCondition`.
- Worker: `setBreakpoints` takes `when?: BreakCondition | null`. No new command; `setBreakpoints` is
  already in `KEEPS_HISTORY`, so changing the condition keeps Back's history (ADR-0016 unchanged).
  `MachineHost.runFrame` goes on past a learner breakpoint whose condition is false;
  `Debugger.advance` does the same for moves.
- UI: the field in `MachinePane` (highlighted while a condition is set, error text under it, not
  applied while wrong), its state in `useDebugger` (emptied on another exercise, not stored), sent
  with every `setBreakpoints`. The paused note says "Breakpoint, X = $27."
- Lessons: 2.3 Run now reaches the last pass itself (breakpoint on `sta $0400,x`, `x = $27`, then
  Step through `sta`, `inx`, `cpx`) instead of "every pass is the same", and shows that an empty
  field stops on the first pass. 2.2 Run adds `x = $3a` on `bcc loop` after the ▶-per-pass walk;
  the 2.2 Make hint uses `y = $1a` on `sty $0400` (line 6) to show `sty` never runs with Z's code.
  2.4 Run adds `x = 1` on `dex` to watch the last pass; 2.4 Make adds `x = 40` / `x = 1` on
  `sta $d800,x`. The `rts` breakpoint instructions stay where they answer "what does the loop
  leave". `content/README.md`, `docs/debugger.md`, `docs/runtime.md`, `docs/architecture.md`.

Actions, counted honestly: after setting the breakpoint on line 6, (1) click the field, (2) type
`x = $27`, (3) press Assemble & run. Three. (Typing is counted as one action; Enter is not needed.)

Verified:

- `src/runtime/condition.test.ts` (real Machine, lesson 2.3's own `row.asm`): without a condition
  the first stop has X = 0; with `x = $27` Assemble & run stops at `sta` with X = $27, A = $51 and
  $0400-$0426 filled, $0427 still a space; Run then finishes the program; `x = $28` never stops;
  `runFrames` honours `x >= 40` at `bne` (X = 40); To rts stops at a conditional breakpoint, a new
  condition keeps the history, Back undoes the move. Parser and comparisons unit-tested.
- Browser smoke test (`lastPassSmoke` in `smoke-debugger.mjs`): lesson 2.3 Run step, breakpoint on
  line 6, a typo explained, then the three actions stop on `sta $0400,x` with X = $27, note
  "Breakpoint, X = $27. Next: sta writes A ($51) to $0427", 39 balls and a space; Run finishes;
  empty field stops with X = $00.
- Every new lesson instruction clicked in Chromium (scratch Playwright script): 2.2 Run stops at
  `bcc` with X = $3A, note "C = 1 → the branch is not taken"; 2.2 Make with `y = $1a` never stops
  and the program returns; 2.3 as above, three Steps end on `bne` with X = $28, "Z = 1 → the branch
  is not taken"; 2.4 Run `x = 1` on `dex`, one Step: X = $00, Z = 1; 2.4 Make `x = 40` → "$D828",
  `x = 1` → "$D801". Screenshots at 1440 and 1280 wide: the field fits on one row under the
  transport buttons.
- `npm test` (1012 passed, none skipped; the four AI-export snapshots updated for the 2.4 Make
  text), `npm run build`, `lint`, `typecheck`, `format:check`, `npm run test:browser` (passed),
  `node scripts/walk-lessons.mjs` (13 lessons, 0 notes).

Open:

- T-061 (new): Over on an instruction that is not a `jsr` does not stop after it; it runs to the
  next breakpoint or on in real time (found while writing the tests; measured in the ticket).
- One condition for all breakpoints; a per-breakpoint condition or a memory condition can come
  later if a lesson needs it (ADR-0017).


### 2026-12-12 orchestrator
Reviewed the worker-side diff (`condition.ts`, `host.ts`, `debug.ts`, `protocol.ts`) and ADR-0017,
and merged to main without conflicts. On main: 1012 tests pass with none skipped, lint, typecheck,
format check and build pass, `npm run test:browser` passes and the lesson walk completes all 13
lessons with 0 notes. Done. ADR-0017 stays `proposed` until the owner confirms it. Follow-up: T-061.
