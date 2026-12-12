// Test fixture lessons (T-070): lessons that exercise the lesson format but are not part of the
// course. Loaded by tests, by the check machine, and by the app only when the page is opened with
// `?fixtures` (the browser smoke test does that), so the course map and the content harness never
// count them.
import type { Lesson } from '../lesson';
import { parseCourse } from '../content';

const RAW = import.meta.glob('./**/*.{md,asm}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

let cached: Lesson[] | null = null;

/** The fixture lessons under src/course/fixtures/, in course order. */
export function loadFixtures(): Lesson[] {
  cached ??= parseCourse(
    Object.fromEntries(
      Object.entries(RAW).map(([k, v]) => [k.replace(/^\.\//, 'src/course/fixtures/'), v]),
    ),
  );
  return cached;
}
