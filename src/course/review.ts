// The review queue (T-009, ADR-0015): short recall questions from the review banks of completed
// lessons, scheduled with Leitner boxes. Pure TS: the schedule is a function of the stored review
// state, the lessons and the clock, which callers pass in (`now`, ms since 1970), so tests are
// deterministic. The state lives in `Progress.review` (docs/progress-format.md).
//
// Rule: a question enters box 1, due at once, when its lesson is complete. Answered right, it moves
// up one box (at most 5) and is due again after that box's interval (box 2: 2 days, box 3: 4, box
// 4: 8, box 5: 16); answered wrong, it goes back to box 1 and is due the next day. A session asks at most
// SESSION_SIZE due questions, lowest box first, then the longest overdue.
import type { Lesson } from './lesson';
import { lessonComplete, type Progress } from './progress';
import type { Question } from './questions';

/** Days until a question in box n (1 … 5) is due again; index 0 is box 1. */
export const BOX_INTERVALS = [1, 2, 4, 8, 16] as const;
export const MAX_BOX = BOX_INTERVALS.length;
/** Questions asked in one review session at most. */
export const SESSION_SIZE = 6;
/** A lesson's questions all in this box or higher: its instructions count as fluent (map.ts). */
export const FLUENT_BOX = 3;

/** A local calendar day, "2026-12-12". Days compare as text. */
export type Day = string;

export interface CardState {
  /** Leitner box, 1 … MAX_BOX. */
  box: number;
  /** The day the question is due again. */
  due: Day;
  /** Answers given, right and wrong. */
  right: number;
  wrong: number;
  /** The day it was last answered; missing for a question never asked. */
  last?: Day;
}

export interface ReviewState {
  /** By card key, `<lesson id>/<question id>` ("2.2/bcc"). */
  cards: Record<string, CardState>;
}

export interface ReviewItem {
  key: string;
  lesson: Lesson;
  question: Question;
  /** Undefined for a question that has never been asked. */
  card: CardState | undefined;
}

export const cardKey = (lesson: Lesson, question: Question): string =>
  `${lesson.id}/${question.id}`;

/** The local calendar day of a moment. */
export function dayOf(now: number): Day {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** `day` plus `n` days (calendar arithmetic, safe across daylight-saving changes). */
export function addDays(day: Day, n: number): Day {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: Day, b: Day): number {
  const t = (s: Day) => Date.parse(`${s}T00:00:00Z`);
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/** Every review question of every completed lesson, in course order, with its stored state. */
export function reviewItems(lessons: readonly Lesson[], p: Progress): ReviewItem[] {
  const cards = p.review?.cards ?? {};
  const out: ReviewItem[] = [];
  for (const lesson of lessons) {
    if (!lessonComplete(lesson, p.lessons[lesson.id])) continue;
    for (const question of lesson.review) {
      const key = cardKey(lesson, question);
      out.push({ key, lesson, question, card: cards[key] });
    }
  }
  return out;
}

/** Due on `today`: never asked, or due today or earlier. */
export function isDue(item: ReviewItem, today: Day): boolean {
  return !item.card || item.card.due <= today;
}

/**
 * Every question due at `now`, in the order a session asks them: lowest box first (a question
 * never asked counts as box 1), then the longest overdue (never asked counts as due today), then
 * course order.
 */
export function dueItems(lessons: readonly Lesson[], p: Progress, now: number): ReviewItem[] {
  const today = dayOf(now);
  const items = reviewItems(lessons, p);
  const order = new Map(items.map((it, i) => [it.key, i]));
  return items
    .filter((it) => isDue(it, today))
    .sort(
      (a, b) =>
        (a.card?.box ?? 1) - (b.card?.box ?? 1) ||
        (a.card?.due ?? today).localeCompare(b.card?.due ?? today) ||
        order.get(a.key)! - order.get(b.key)!,
    );
}

/** The questions of the next session: the first SESSION_SIZE due ones. */
export function reviewSession(
  lessons: readonly Lesson[],
  p: Progress,
  now: number,
  size = SESSION_SIZE,
): ReviewItem[] {
  return dueItems(lessons, p, now).slice(0, size);
}

/** The new state of a card after an answer on day `today`. */
export function answerCard(card: CardState | undefined, correct: boolean, today: Day): CardState {
  // A question never asked is in box 1.
  const box = correct ? Math.min((card?.box ?? 1) + 1, MAX_BOX) : 1;
  return {
    box,
    due: addDays(today, correct ? BOX_INTERVALS[box - 1]! : 1),
    right: (card?.right ?? 0) + (correct ? 1 : 0),
    wrong: (card?.wrong ?? 0) + (correct ? 0 : 1),
    last: today,
  };
}

/** Record an answer to the question with card key `key`. */
export function recordReview(p: Progress, key: string, correct: boolean, now: number): Progress {
  const cards = p.review?.cards ?? {};
  return {
    ...p,
    review: {
      ...p.review,
      cards: { ...cards, [key]: answerCard(cards[key], correct, dayOf(now)) },
    },
  };
}

/**
 * The next day anything is due after today, for "nothing due; next review on …". Null when no
 * question has been asked yet and none is due.
 */
export function nextDueDay(lessons: readonly Lesson[], p: Progress, now: number): Day | null {
  const today = dayOf(now);
  const days = reviewItems(lessons, p)
    .map((it) => it.card?.due)
    .filter((d): d is Day => d !== undefined && d > today)
    .sort();
  return days[0] ?? null;
}

// ---- loading -------------------------------------------------------------------------------

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0;

/**
 * The review state from stored JSON, or undefined when there is none. Malformed cards are dropped
 * one by one, so a damaged card does not lose the others.
 */
export function cleanReview(v: unknown): ReviewState | undefined {
  if (!isObj(v)) return undefined;
  const cards: Record<string, CardState> = {};
  if (isObj(v.cards)) {
    for (const [key, c] of Object.entries(v.cards)) {
      if (!isObj(c) || typeof c.due !== 'string' || !DAY.test(c.due)) continue;
      const box = count(c.box);
      if (box < 1 || box > MAX_BOX) continue;
      const card: CardState = { box, due: c.due, right: count(c.right), wrong: count(c.wrong) };
      if (typeof c.last === 'string' && DAY.test(c.last)) card.last = c.last;
      cards[key] = card;
    }
  }
  return { cards };
}
