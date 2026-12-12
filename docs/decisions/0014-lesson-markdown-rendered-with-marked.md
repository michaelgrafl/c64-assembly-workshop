---
id: ADR-0014
title: Lesson Markdown is rendered with the marked library
status: accepted
date: 2026-12-12
decided-by: T-007 (proposal)
---
## Context
Lesson steps, prediction questions, explanations and hints are Markdown (ADR-0011). The course pane
has to render them. Lessons will use paragraphs, `###` headings, lists, inline code, code blocks and
emphasis, and authors (T-010) should not have to stay inside a home-made subset.

## Decision
Render lesson Markdown with `marked` (one dependency, no further dependencies) in
`src/ui/course/Markdown.tsx`, and insert the HTML with React's `dangerouslySetInnerHTML`. Only
lesson content bundled from `content/` is rendered this way; the learner's own text (notes, code,
guesses) is never rendered as Markdown or HTML.

## Consequences
- Lessons can use all of CommonMark and GitHub tables.
- The HTML is trusted because the content is ours and reviewed like code. Rendering anything
  user-supplied as Markdown would need sanitising first.
- About 58 KB (minified, measured with esbuild) more in the app bundle.

## Alternatives considered
- A small own renderer: no dependency, but every construct an author uses would need code and tests.
- `react-markdown`: renders to React elements without raw HTML, but pulls in the unified/remark
  stack (dozens of packages).
