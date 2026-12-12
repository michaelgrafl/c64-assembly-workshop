# Content

The lessons: one directory per lesson, `module-<m>/<m>.<n>-<slug>/`, with `lesson.md` (front matter
with checks, hints and predictions, then the lesson text) and the lesson's `.asm` programs. The
format is documented in `docs/lesson-format.md`; `module-2/` has two sample lessons to copy.

`npm test` runs every reference solution in the emulator against its own checks (ADR-0003).
