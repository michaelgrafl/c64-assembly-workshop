// Small helpers for strict validation of hand-written lesson data. Every problem is collected with
// the path to the offending value (e.g. `exercises.run.checks[2].range`), so a typo in a lesson
// fails with a message that says where it is and, for misspelt keys, what was probably meant.
import { parseNumber } from './format';

export class Issues {
  readonly list: string[] = [];
  add(path: string, message: string): void {
    this.list.push(path ? `${path}: ${message}` : message);
  }
  get ok(): boolean {
    return this.list.length === 0;
  }
}

export function join(path: string, key: string | number): string {
  if (typeof key === 'number') return `${path}[${key}]`;
  return path ? `${path}.${key}` : key;
}

/** Edit distance with adjacent transpositions ("rnage" is one edit from "range"). */
function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2]![j - 2]! + 1);
      }
      d[i]![j] = v;
    }
  }
  return d[a.length]![b.length]!;
}

/** ` (did you mean "range"?)` or empty. */
export function suggest(word: string, choices: readonly string[]): string {
  let best = '';
  let bestD = Infinity;
  for (const c of choices) {
    const dist = distance(word.toLowerCase(), c.toLowerCase());
    if (dist < bestD) [best, bestD] = [c, dist];
  }
  const allowed = word.length <= 2 ? 0 : word.length <= 5 ? 1 : 2;
  return bestD <= allowed ? ` (did you mean "${best}"?)` : '';
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function missing(path: string, issues: Issues): null {
  issues.add(path, 'missing');
  return null;
}

/**
 * A mapping with only the given keys (`required` and `optional` together); reports unknown keys.
 * Missing required keys are reported by the validator that reads each of them (`str`, `int`, ...),
 * so every problem is reported once.
 */
export function record(
  v: unknown,
  path: string,
  issues: Issues,
  keys: { required?: readonly string[]; optional?: readonly string[] },
): Record<string, unknown> | null {
  if (v === undefined) return missing(path, issues);
  if (!isRecord(v)) {
    issues.add(path, `expected a mapping (key: value lines), got ${describe(v)}`);
    return null;
  }
  const required = keys.required ?? [];
  const allowed = [...required, ...(keys.optional ?? [])];
  for (const k of Object.keys(v)) {
    if (!allowed.includes(k)) {
      issues.add(
        join(path, k),
        `unknown key${suggest(k, allowed)}; allowed: ${allowed.join(', ')}`,
      );
    }
  }
  return v;
}

export function describe(v: unknown): string {
  if (v === null || v === undefined) return 'nothing';
  if (Array.isArray(v)) return 'a list';
  if (typeof v === 'object') return 'a mapping';
  return `${typeof v} ${JSON.stringify(v)}`;
}

export function str(v: unknown, path: string, issues: Issues): string | null {
  if (v === undefined) return missing(path, issues);
  if (typeof v === 'string' && v.trim() !== '') return v;
  issues.add(path, `expected text, got ${describe(v)}`);
  return null;
}

export function bool(v: unknown, path: string, issues: Issues): boolean | null {
  if (v === undefined) return missing(path, issues);
  if (typeof v === 'boolean') return v;
  issues.add(path, `expected true or false, got ${describe(v)}`);
  return null;
}

export function int(
  v: unknown,
  path: string,
  issues: Issues,
  min: number,
  max: number,
): number | null {
  if (v === undefined) return missing(path, issues);
  const n = parseNumber(v);
  if (n === null) {
    issues.add(path, `expected a number such as 40, "$28" or "%0101", got ${describe(v)}`);
    return null;
  }
  if (n < min || n > max) {
    issues.add(path, `${n} is out of range (${min} to ${max})`);
    return null;
  }
  return n;
}

export function oneOf<T extends string>(
  v: unknown,
  path: string,
  issues: Issues,
  choices: readonly T[],
): T | null {
  if (v === undefined) return missing(path, issues);
  if (typeof v === 'string' && (choices as readonly string[]).includes(v)) return v as T;
  const hint = typeof v === 'string' ? suggest(v, choices) : '';
  issues.add(path, `expected one of ${choices.join(', ')}, got ${describe(v)}${hint}`);
  return null;
}

export function list(v: unknown, path: string, issues: Issues): unknown[] | null {
  if (v === undefined) return missing(path, issues);
  if (Array.isArray(v)) return v;
  issues.add(path, `expected a list (lines starting with "- "), got ${describe(v)}`);
  return null;
}
