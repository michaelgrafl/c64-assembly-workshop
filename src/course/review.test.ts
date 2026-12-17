import { describe, expect, it } from 'vitest';
import { MNEMONICS } from '../assembler';
import { loadCourse } from './content';
import { instructionCoverage, landmarkCoverage } from './map';
import { answerText } from './questions';
import { EXERCISE_STEPS, type Lesson } from './lesson';
import {
  emptyExerciseProgress,
  emptyLessonProgress,
  emptyProgress,
  exportProgress,
  importProgress,
  parseProgress,
  type Progress,
} from './progress';
import {
  BOX_INTERVALS,
  SESSION_SIZE,
  addDays,
  answerCard,
  cardKey,
  cleanReview,
  dayOf,
  daysBetween,
  dueItems,
  nextDueDay,
  recordReview,
  reviewItems,
  reviewSession,
} from './review';

const lessons = loadCourse();
const byId = (id: string) => lessons.find((l) => l.id === id)!;
const l22 = byId('2.2');
const l23 = byId('2.3');
const l24 = byId('2.4');

/** Local noon of a day, so tests do not depend on the time zone they run in. */
const at = (day: string, hour = 12) => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, hour).getTime();
};

/** Progress with these lessons complete: every exercise passed, every quiz question answered. */
function completed(...ls: Lesson[]): Progress {
  const p = emptyProgress();
  for (const l of ls) {
    const lp = emptyLessonProgress(l);
    for (const s of EXERCISE_STEPS) {
      if (l.exercises[s])
        lp.exercises[s] = { ...emptyExerciseProgress(), attempts: 1, passed: true };
    }
    // A project is complete when every milestone's tests have passed (T-073).
    if (l.project)
      lp.milestones = Object.fromEntries(
        l.project.milestones.map((m) => [
          m.id,
          { ...emptyExerciseProgress(), attempts: 1, passed: true },
        ]),
      );
    // Complete also means every quiz question settled (T-021): answered right the first time.
    lp.quiz = Object.fromEntries(
      Object.values(l.quiz)
        .flatMap((qs) => qs ?? [])
        .map((q) => [q.id, { answer: answerText(q), tries: 1, right: true, revealed: false }]),
    );
    p.lessons[l.id] = lp;
  }
  return p;
}

/** Answer every question of a session: `right` decides per card key. */
function answerAll(p: Progress, now: number, right: (key: string) => boolean): Progress {
  for (const it of reviewSession(lessons, p, now)) p = recordReview(p, it.key, right(it.key), now);
  return p;
}

describe('days', () => {
  it('uses the local calendar day', () => {
    expect(dayOf(at('2026-12-12', 0))).toBe('2026-12-12');
    expect(dayOf(at('2026-12-12', 23))).toBe('2026-12-12');
  });
  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-28', 16)).toBe('2026-04-13');
    expect(daysBetween('2026-12-12', '2026-12-28')).toBe(16);
  });
});

describe('Leitner boxes', () => {
  it('a right answer moves up one box and waits that box’s interval', () => {
    expect(BOX_INTERVALS).toEqual([1, 2, 4, 8, 16]);
    let c = answerCard(undefined, true, '2026-12-12');
    expect(c).toEqual({ box: 2, due: '2026-12-14', right: 1, wrong: 0, last: '2026-12-12' });
    c = answerCard(c, true, '2026-12-14');
    expect(c).toMatchObject({ box: 3, due: '2026-12-18' });
    c = answerCard(c, true, '2026-12-18');
    expect(c).toMatchObject({ box: 4, due: '2026-12-26' });
    c = answerCard(c, true, '2026-12-26');
    expect(c).toMatchObject({ box: 5, due: '2027-01-11' });
    c = answerCard(c, true, '2027-01-11');
    expect(c).toMatchObject({ box: 5, due: '2027-01-27', right: 5, wrong: 0 });
  });

  it('a wrong answer goes back to box 1, due the next day', () => {
    let c = answerCard(undefined, true, '2026-12-12');
    c = answerCard(c, true, '2026-12-14');
    c = answerCard(c, false, '2026-12-18');
    expect(c).toEqual({ box: 1, due: '2026-12-19', right: 2, wrong: 1, last: '2026-12-18' });
    expect(answerCard(undefined, false, '2026-12-12')).toMatchObject({ box: 1, due: '2026-12-13' });
  });
});

describe('the queue', () => {
  it('asks about every module once the course is complete', () => {
    const due = dueItems(lessons, completed(...lessons), at('2026-12-12'));
    expect([...new Set(due.map((i) => i.lesson.module))]).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(new Set(due.map((i) => i.lesson.id)).size).toBe(
      lessons.filter((l) => l.review.length > 0).length,
    );
  });

  it('covers every landmark, and every instruction but eleven the course does without', () => {
    const p = completed(...lessons);
    const open = (c: { coverage: string }) => c.coverage === 'not-yet';
    expect(landmarkCoverage(lessons, p).filter(open)).toEqual([]);
    expect(
      instructionCoverage(lessons, p, MNEMONICS)
        .filter(open)
        .map((c) => c.item),
    ).toEqual(['bit', 'bmi', 'bpl', 'brk', 'bvc', 'bvs', 'clv', 'nop', 'rti', 'tsx', 'txs']);
  });

  it('is empty until a lesson is complete; then its whole review bank is due', () => {
    expect(reviewItems(lessons, emptyProgress())).toEqual([]);
    const started = emptyProgress();
    started.lessons['2.3'] = emptyLessonProgress(l23);
    expect(dueItems(lessons, started, at('2026-12-12'))).toEqual([]);

    const p = completed(l23);
    const due = dueItems(lessons, p, at('2026-12-12'));
    expect(due.map((d) => d.key)).toEqual(l23.review.map((q) => `2.3/${q.id}`));
    expect(due.every((d) => d.card === undefined)).toBe(true);
  });

  it('caps a session at SESSION_SIZE, in course order for new questions', () => {
    const p = completed(l22, l23);
    const total = l22.review.length + l23.review.length;
    expect(total).toBeGreaterThan(SESSION_SIZE);
    const s = reviewSession(lessons, p, at('2026-12-12'));
    expect(s).toHaveLength(SESSION_SIZE);
    expect(s.map((x) => x.key)).toEqual(
      [...l22.review.map((q) => `2.2/${q.id}`), ...l23.review.map((q) => `2.3/${q.id}`)].slice(
        0,
        SESSION_SIZE,
      ),
    );
  });

  it('waits for the quiz too: passed exercises with an unanswered quiz are not complete', () => {
    const p = completed(l23);
    const quizless = {
      ...p,
      lessons: { ...p.lessons, [l23.id]: { ...p.lessons[l23.id]!, quiz: {} } },
    };
    expect(Object.values(l23.quiz).flat().length).toBeGreaterThan(0);
    expect(dueItems(lessons, quizless, at('2026-12-12'))).toEqual([]);
    expect(dueItems(lessons, p, at('2026-12-12')).length).toBe(l23.review.length);
  });

  it('an answered question is not due again until its box interval has passed', () => {
    const now = at('2026-12-12');
    let p = completed(l23);
    p = answerAll(p, now, () => true);
    const asked = new Set(
      reviewItems(lessons, p)
        .filter((i) => i.card)
        .map((i) => i.key),
    );
    expect(asked.size).toBe(Math.min(SESSION_SIZE, l23.review.length));
    // Later the same day: only the ones not yet asked.
    const later = dueItems(lessons, p, at('2026-12-12', 22)).map((i) => i.key);
    expect(later.some((k) => asked.has(k))).toBe(false);
    // Answered right, they moved to box 2: not due the next day, due the day after.
    const tomorrow = dueItems(lessons, p, at('2026-12-13')).map((i) => i.key);
    expect(tomorrow.some((k) => asked.has(k))).toBe(false);
    const after = dueItems(lessons, p, at('2026-12-14')).map((i) => i.key);
    expect([...asked].every((k) => after.includes(k))).toBe(true);
  });

  it('asks missed questions before newer and better-known ones', () => {
    const d1 = at('2026-12-12');
    let p = completed(l23);
    const [miss, ...rest] = l23.review.map((q) => cardKey(l23, q));
    p = answerAll(p, d1, (k) => k !== miss);
    // Day 2: only the missed one is due (the others moved to box 2). Miss it again.
    const d2 = at('2026-12-13');
    p = answerAll(p, d2, (k) => k !== miss);
    // Now lesson 2.4 is complete too: its questions are new.
    p = { ...p, lessons: { ...p.lessons, ...completed(l24).lessons } };
    const d3 = at('2026-12-15'); // the box-2 questions of 2.3 were due on 2026-12-14
    const s = reviewSession(lessons, p, d3);
    expect(s[0]!.key).toBe(miss);
    expect(s[0]!.card).toMatchObject({ box: 1, wrong: 2 });
    // Then new (box 1) questions of 2.4, then the box-2 questions of 2.3.
    const boxes = s.map((x) => x.card?.box ?? 1);
    expect(boxes).toEqual([...boxes].sort((a, b) => a - b));
    expect(s.slice(1).every((x) => x.lesson === l24 || rest.includes(x.key))).toBe(true);
  });

  it('is deterministic: the same state and clock give the same session', () => {
    const p = answerAll(completed(l22, l23, l24), at('2026-12-12'), (k) => k.length % 2 === 0);
    const a = reviewSession(lessons, p, at('2026-12-14')).map((x) => x.key);
    const b = reviewSession(lessons, structuredClone(p), at('2026-12-14')).map((x) => x.key);
    expect(a).toEqual(b);
  });

  it('says when the next review is due once nothing is due today', () => {
    let p = completed(byId('0.3'));
    expect(nextDueDay(lessons, p, at('2026-12-12'))).toBeNull();
    const n = byId('0.3').review.length;
    expect(n).toBeLessThanOrEqual(SESSION_SIZE);
    p = answerAll(p, at('2026-12-12'), () => true);
    expect(dueItems(lessons, p, at('2026-12-12'))).toEqual([]);
    expect(nextDueDay(lessons, p, at('2026-12-12'))).toBe('2026-12-14');
  });

  it('ignores stored cards of questions that no longer exist', () => {
    let p = completed(l23);
    p = recordReview(p, '2.3/no-such-question', false, at('2026-12-12'));
    expect(reviewItems(lessons, p).some((i) => i.key === '2.3/no-such-question')).toBe(false);
  });
});

describe('review state in the progress document', () => {
  it('old documents without review state still load, with no review state', () => {
    const old = { version: 1, current: '2.3', lessons: { '2.3': { step: 'run', done: [] } } };
    const p = parseProgress(old);
    expect(p.review).toBeUndefined();
    expect(p.current).toBe('2.3');
  });

  it('survives export and import', () => {
    let p = completed(l23);
    p = recordReview(p, cardKey(l23, l23.review[0]!), true, at('2026-12-12'));
    p = recordReview(p, cardKey(l23, l23.review[1]!), false, at('2026-12-12'));
    const back = importProgress(exportProgress(p));
    expect(back.review).toEqual(p.review);
    expect(back.version).toBe(1);
  });

  it('drops malformed cards one by one', () => {
    const r = cleanReview({
      cards: {
        ok: { box: 2, due: '2026-12-14', right: 2, wrong: 0, last: '2026-12-12' },
        box0: { box: 0, due: '2026-12-14' },
        box9: { box: 9, due: '2026-12-14' },
        noDue: { box: 1 },
        badDue: { box: 1, due: 'tomorrow' },
        badCounts: { box: 1, due: '2026-12-14', right: -1, wrong: 'x', last: 5 },
        notObj: 3,
      },
      extra: true,
    });
    expect(r).toEqual({
      cards: {
        ok: { box: 2, due: '2026-12-14', right: 2, wrong: 0, last: '2026-12-12' },
        badCounts: { box: 1, due: '2026-12-14', right: 0, wrong: 0 },
      },
    });
    expect(cleanReview(undefined)).toBeUndefined();
    expect(cleanReview('x')).toBeUndefined();
    expect(parseProgress({ version: 1, lessons: {}, review: { cards: 'x' } }).review).toEqual({
      cards: {},
    });
  });
});
