// The app's one ProgressStore, saved in localStorage (ADR-0002, ADR-0013), and hooks to read it.
import { useSyncExternalStore } from 'react';
import {
  ProgressStore,
  loadCourse,
  type KeyValueStorage,
  type Lesson,
  type Progress,
} from '../../course';
import { loadFixtures } from '../../course/fixtures';

/** localStorage, or null where it is unavailable (some private modes throw on access). */
function browserStorage(): KeyValueStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export const progressStore = new ProgressStore(browserStorage());

export function useProgress(): Progress {
  return useSyncExternalStore(
    (l) => progressStore.subscribe(l),
    () => progressStore.get(),
  );
}

let course: { lessons: Lesson[]; error: string | null } | null = null;

/**
 * T-070: the test fixture lessons (src/course/fixtures/) join the course only when the page is
 * opened with `?fixtures`, for the browser smoke test. Nobody else ever sees them.
 */
function withFixtures(): boolean {
  try {
    return new URLSearchParams(globalThis.location?.search ?? '').has('fixtures');
  } catch {
    return false;
  }
}

/** Every lesson, or the content error that stopped loading them. */
export function courseLessons(): { lessons: Lesson[]; error: string | null } {
  if (!course) {
    try {
      course = {
        lessons: [...loadCourse(), ...(withFixtures() ? loadFixtures() : [])],
        error: null,
      };
    } catch (e) {
      course = { lessons: [], error: (e as Error).message };
    }
  }
  return course;
}
