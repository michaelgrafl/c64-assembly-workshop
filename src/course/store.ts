// ProgressStore: holds the learner's Progress, saves it through a storage adapter after every
// change, and tells subscribers. No DOM: the browser passes `window.localStorage` (ADR-0002),
// tests pass memoryStorage().
import { emptyProgress, parseProgress, type Progress } from './progress';

/** The part of the Web Storage API the store needs. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The key progress is saved under. */
export const PROGRESS_KEY = 'c64-workshop.progress';
/** Unreadable progress found at start-up is moved here instead of being overwritten. */
export const DAMAGED_KEY = 'c64-workshop.progress.damaged';

export function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

export class ProgressStore {
  private state: Progress;
  private readonly listeners = new Set<() => void>();
  private readonly storage: KeyValueStorage | null;
  /** Why the last save failed (storage full or blocked), or null. */
  saveError: string | null = null;
  /** Set when the stored progress could not be read at start-up (it was kept under DAMAGED_KEY). */
  loadError: string | null = null;

  constructor(storage: KeyValueStorage | null) {
    this.storage = storage;
    this.state = this.load();
  }

  private load(): Progress {
    let raw: string | null;
    try {
      raw = this.storage?.getItem(PROGRESS_KEY) ?? null;
    } catch (e) {
      this.loadError = `could not read saved progress: ${(e as Error).message}`;
      return emptyProgress();
    }
    if (raw === null) return emptyProgress();
    try {
      return parseProgress(JSON.parse(raw));
    } catch (e) {
      this.loadError = `saved progress could not be read (${(e as Error).message}); it was kept under "${DAMAGED_KEY}"`;
      try {
        this.storage?.setItem(DAMAGED_KEY, raw);
      } catch {
        // Nothing more to do.
      }
      return emptyProgress();
    }
  }

  get(): Progress {
    return this.state;
  }

  /** Replace the state with `f(state)` and save it. */
  update(f: (p: Progress) => Progress): void {
    const next = f(this.state);
    if (next === this.state) return;
    this.set(next);
  }

  /** Replace everything (import). */
  set(next: Progress): void {
    this.state = next;
    try {
      this.storage?.setItem(PROGRESS_KEY, JSON.stringify(next));
      this.saveError = null;
    } catch (e) {
      this.saveError = `progress could not be saved: ${(e as Error).message}`;
    }
    for (const l of this.listeners) l();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
