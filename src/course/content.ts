// The course content: every lesson under content/, bundled by Vite (and loaded the same way under
// Vitest), so the browser and the tests see exactly the same files.
import type { Lesson } from './lesson';
import { LESSON_FILE, LessonError, parseLesson } from './parse';

const RAW = import.meta.glob('../../content/**/*.{md,asm}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** Group files by lesson directory ("content/module-2/2.3-indexing-with-x"). */
export function lessonDirectories(
  raw: Record<string, string>,
): Map<string, Record<string, string>> {
  const byDir = new Map<string, Record<string, string>>();
  const paths = Object.keys(raw).map((p) => p.replace(/^(\.\.\/)+/, ''));
  const dirs = new Set(
    paths
      .filter((p) => p.endsWith(`/${LESSON_FILE}`))
      .map((p) => p.slice(0, -LESSON_FILE.length - 1)),
  );
  for (const [key, text] of Object.entries(raw)) {
    const path = key.replace(/^(\.\.\/)+/, '');
    const dir = [...dirs].find((d) => path.startsWith(`${d}/`));
    if (!dir) continue;
    const files = byDir.get(dir) ?? {};
    files[path.slice(dir.length + 1)] = text;
    byDir.set(dir, files);
  }
  return byDir;
}

/**
 * Parse lessons from raw files keyed by path, sorted by module and lesson number. Throws one error
 * listing the problems of every broken lesson.
 */
export function parseCourse(raw: Record<string, string>): Lesson[] {
  const lessons: Lesson[] = [];
  const errors: string[] = [];
  for (const [dir, files] of lessonDirectories(raw)) {
    try {
      lessons.push(parseLesson(dir, files));
    } catch (e) {
      if (!(e instanceof LessonError)) throw e;
      errors.push(e.message);
    }
  }
  const seen = new Map<string, string>();
  for (const l of lessons) {
    const other = seen.get(l.id);
    if (other) errors.push(`${l.dir} and ${other} both have lesson id ${l.id}`);
    seen.set(l.id, l.dir);
  }
  if (errors.length) throw new Error(errors.join('\n'));
  return lessons.sort((a, b) => a.module - b.module || a.number - b.number);
}

let cached: Lesson[] | null = null;

/** All lessons in content/, in course order. */
export function loadCourse(): Lesson[] {
  cached ??= parseCourse(RAW);
  return cached;
}
