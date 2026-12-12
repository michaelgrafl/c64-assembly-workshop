---
id: T-090
title: 'Lesson front matter: " #" starts a YAML comment and cuts questions short'
status: todo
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
