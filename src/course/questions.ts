// Questions answered without running a program: quiz questions shown in a lesson step, and the
// lesson's review bank for spaced recall (T-009). Format: docs/lesson-format.md, "Questions".
import {
  Issues,
  describe,
  hex2,
  hex4,
  join,
  list,
  oneOf,
  parseNumber,
  record,
  str,
} from '../checks';

/** How the learner must write a number answer. */
export type Notation = 'hex' | 'decimal' | 'binary';
export const NOTATIONS: readonly Notation[] = ['hex', 'decimal', 'binary'];

export type Answer =
  /** A number. With `notation`, the learner must write it that way ("$FF in decimal?"). */
  | { kind: 'number'; value: number; notation?: Notation; format: Notation }
  /** One of `choices` is right. */
  | { kind: 'choice'; choices: string[]; correct: number }
  /** Free text; any of `accept` is right (case and spacing do not matter). */
  | { kind: 'text'; accept: string[] };

export interface Question {
  /** Unique within the lesson (quiz and review together). */
  id: string;
  /** Markdown. */
  question: string;
  answer: Answer;
  /** Markdown shown after the learner answers. */
  explain?: string;
}

/** Lower case, single spaces, no space after a comma: "STA  $D020" → "sta $d020". */
function normalise(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ',');
}

/** The learner's text read as a number in the required notation, or null. */
export function readNumber(input: string, notation?: Notation): number | null {
  const s = input.trim().replace(/[\s_]/g, '');
  if (notation === undefined) return parseNumber(s);
  const m =
    notation === 'hex'
      ? /^\$?([0-9a-f]+)$/i.exec(s)
      : notation === 'binary'
        ? /^%?([01]+)$/.exec(s)
        : /^([0-9]+)$/.exec(s);
  if (!m) return null;
  return parseInt(m[1]!, notation === 'hex' ? 16 : notation === 'binary' ? 2 : 10);
}

/**
 * Is `input` a right answer? For a choice question `input` is the chosen choice's text. Numbers
 * may be written in any notation the assembler takes ($ff, %1111, 255) unless the question sets
 * one; then hex may omit the `$` and binary the `%`, and spaces between digits are ignored.
 */
export function checkAnswer(q: Question, input: string): boolean {
  const a = q.answer;
  switch (a.kind) {
    case 'number':
      return readNumber(input, a.notation) === a.value;
    case 'choice':
      return normalise(input) === normalise(a.choices[a.correct]!);
    case 'text':
      return a.accept.some((t) => normalise(t) === normalise(input));
  }
}

/** The right answer as the app should show it: `$28`, `40`, `%00101000`, or the text. */
export function answerText(q: Question): string {
  const a = q.answer;
  switch (a.kind) {
    case 'number':
      if (a.format === 'hex') return a.value > 0xff ? hex4(a.value) : hex2(a.value);
      if (a.format === 'binary') return '%' + a.value.toString(2).padStart(8, '0');
      return String(a.value);
    case 'choice':
      return a.choices[a.correct]!;
    case 'text':
      return a.accept[0]!;
  }
}

function formatOf(raw: unknown): Notation {
  if (typeof raw === 'string' && raw.trim().startsWith('$')) return 'hex';
  if (typeof raw === 'string' && raw.trim().startsWith('%')) return 'binary';
  return 'decimal';
}

function parseQuestion(v: unknown, path: string, issues: Issues): Question | null {
  const r = record(v, path, issues, {
    required: ['id', 'question', 'answer'],
    optional: ['choices', 'notation', 'explain'],
  });
  if (!r) return null;
  const before = issues.list.length;
  const id = str(r.id, join(path, 'id'), issues);
  if (id !== null && !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    issues.add(join(path, 'id'), `"${id}" should be lower case letters, digits and dashes`);
  }
  const question = str(r.question, join(path, 'question'), issues);
  const explain =
    r.explain === undefined ? undefined : str(r.explain, join(path, 'explain'), issues);
  let answer: Answer | null = null;
  const raw = r.answer;
  if (r.choices !== undefined) {
    const choices = (list(r.choices, join(path, 'choices'), issues) ?? []).map((c, i) =>
      typeof c === 'number' ? String(c) : str(c, join(join(path, 'choices'), i), issues),
    );
    if (choices.length < 2) issues.add(join(path, 'choices'), 'needs at least two choices');
    if (r.notation !== undefined) issues.add(join(path, 'notation'), 'only for number answers');
    const want = typeof raw === 'number' ? String(raw) : str(raw, join(path, 'answer'), issues);
    const correct = want === null ? -1 : choices.indexOf(want);
    if (want !== null && correct < 0) {
      issues.add(join(path, 'answer'), `"${want}" is not one of the choices`);
    }
    if (choices.every((c) => c !== null) && correct >= 0) {
      answer = { kind: 'choice', choices: choices as string[], correct };
    }
  } else if (Array.isArray(raw)) {
    const accept = raw.map((t, i) =>
      typeof t === 'number' ? String(t) : str(t, join(join(path, 'answer'), i), issues),
    );
    if (accept.length === 0) issues.add(join(path, 'answer'), 'needs at least one answer');
    if (r.notation !== undefined) issues.add(join(path, 'notation'), 'only for number answers');
    if (accept.length && accept.every((t) => t !== null)) {
      answer = { kind: 'text', accept: accept as string[] };
    }
  } else {
    const value = parseNumber(raw);
    if (value !== null) {
      const notation =
        r.notation === undefined
          ? undefined
          : oneOf(r.notation, join(path, 'notation'), issues, NOTATIONS);
      answer = {
        kind: 'number',
        value,
        ...(notation ? { notation } : {}),
        format: notation ?? formatOf(raw),
      };
    } else if (typeof raw === 'string' && raw.trim() !== '') {
      if (r.notation !== undefined) issues.add(join(path, 'notation'), 'only for number answers');
      answer = { kind: 'text', accept: [raw] };
    } else {
      issues.add(
        join(path, 'answer'),
        `expected a number ("$28", 40, "%0101"), a text or a list of texts, got ${describe(raw)}`,
      );
    }
  }
  if (issues.list.length > before || !id || !question || !answer) return null;
  return { id, question, answer, ...(explain ? { explain } : {}) };
}

/** Parse a list of questions; `ids` collects ids across lists so they are unique in a lesson. */
export function parseQuestions(
  v: unknown,
  path: string,
  issues: Issues,
  ids: Set<string>,
): Question[] {
  const out: Question[] = [];
  const raw = list(v, path, issues) ?? [];
  if (Array.isArray(v) && raw.length === 0) issues.add(path, 'needs at least one question');
  raw.forEach((q, i) => {
    const p = join(path, i);
    const parsed = parseQuestion(q, p, issues);
    if (!parsed) return;
    if (ids.has(parsed.id)) issues.add(join(p, 'id'), `"${parsed.id}" is used by another question`);
    ids.add(parsed.id);
    out.push(parsed);
  });
  return out;
}
