---
id: T-090
title: 'Lesson front matter: " #" starts a YAML comment and cuts questions short'
status: done
depends: []
decisions: [ADR-0011]
---

## Goal

No lesson text in the front matter is silently cut short, and the content harness catches it when
someone writes it again.

## Background

In a plain (unquoted) YAML scalar, a space followed by `#` starts a comment. So

```yaml
question: X holds `$3A`. After `cpx #$3a`, is C set or clear?
```

parses as "X holds `$3A`. After `cpx" and the learner sees a truncated question with a stray
backtick. Found by T-080 with `scripts/walk-lessons.mjs` ("raw markdown?" notes) on the module 3
recall questions, which T-080 fixed by quoting. The review banks are not shown by the walk, so
these older ones are still cut short (found by looking for front-matter strings with an odd number
of backticks):

- 1.2 `review[5]`: "Does `sta"
- 2.2 `review[0]`: "X holds `$3A`. After `cpx"
- 2.2 `review[1]`: "X holds `$39`. After `cpx"
- 2.2 `review[3]`: "After `cmp"

## Scope

- Quote those four questions (single quotes, as in module 3).
- Add a content-harness check (in `src/course/content.test.ts` or the parser) that rejects a
  front-matter string with an odd number of backticks, or better, a plain scalar whose source line
  contains ` #`. Make sure every existing lesson passes it.

## Acceptance

`npm test` fails on a lesson with an unquoted `` `cpx #$3a` `` in a question and passes on all
lessons.

## Log

### 2026-12-12 (implementation agent)

Done:

- `src/course/parse.ts` (`lintScalars`): every lesson's front matter is now rejected with the line
  number when (a) an unquoted value has a trailing YAML comment (a ` #` cut it short; lesson front
  matter has no comments, so it is always this mistake), (b) a line inside a block value (`>-`,
  `|`) starts with a quote (the quote is shown as text), or (c) a text has an odd number of
  backticks. Documented in `docs/lesson-format.md`, "Quoting text".
- Quoted the four questions (1.2 `review` "Does `sta #$05` exist?", 2.2 `review` three).
- The new check found a second form of the same mistake in module 3: nine hint and explanation
  lines inside `>-` blocks had been wrapped in single quotes to avoid the comment, which inside a
  block value only shows the quotes to the learner ("'Put a breakpoint on …the'"). Removed the
  quotes (3.1, 3.2, 3.3 ×2, 3.4 ×3, 3.5, 3.6). Same cause, same test, so done here.

Verified:

- `src/course/parse.test.ts`: a lesson with an unquoted `` `cpx #$3a` `` in a review question fails
  with "front matter line 24: " #" in an unquoted value starts a YAML comment …"; the same question
  quoted passes; the block-quote and backtick cases fail with their line.
- Before the content fixes, loading the course reported exactly the 4 questions above and the 9
  block lines; after, `npx vitest run src/course/parse.test.ts src/course/content.test.ts` passes
  (145 tests). lint and typecheck pass on the changed files.

Open: nothing.

### 2026-12-12 orchestrator

Merged to main without conflicts. On main: 1319 tests pass with none skipped, lint, typecheck,
format check and build pass, `npm run test:browser` passes and the lesson walk completes all 24
lessons with 0 notes. Done.
