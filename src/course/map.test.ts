import { describe, expect, it } from 'vitest';
import { MNEMONICS } from '../assembler';
import { loadCourse } from './content';
import { answerText } from './questions';
import { EXERCISE_STEPS, type Lesson } from './lesson';
import { instructionCoverage, landmarkCoverage, moduleViews, slowSpots } from './map';
import {
  emptyExerciseProgress,
  emptyLessonProgress,
  emptyProgress,
  type Progress,
} from './progress';
import { cardKey, recordReview } from './review';

const lessons = loadCourse();
const byId = (id: string) => lessons.find((l) => l.id === id)!;
const noon = (d: number) => new Date(2026, 11, d, 12).getTime();

function complete(p: Progress, ...ls: Lesson[]): Progress {
  const next = structuredClone(p);
  for (const l of ls) {
    const lp = emptyLessonProgress(l);
    for (const s of EXERCISE_STEPS) {
      if (l.exercises[s])
        lp.exercises[s] = { ...emptyExerciseProgress(), attempts: 1, passed: true };
    }
    // Complete also means every quiz question settled (T-021): answered right the first time.
    lp.quiz = Object.fromEntries(
      Object.values(l.quiz)
        .flatMap((qs) => qs ?? [])
        .map((q) => [q.id, { answer: answerText(q), tries: 1, right: true, revealed: false }]),
    );
    next.lessons[l.id] = lp;
  }
  return next;
}

describe('module views', () => {
  it('shows every planned module; those without lessons are unwritten', () => {
    const v = moduleViews(lessons, emptyProgress());
    expect(v).toHaveLength(12);
    const written = v.filter((m) => m.lessons.length > 0).map((m) => m.module.id);
    // Module numbers of the lessons, and the Pong milestone, whose project is lesson 6.5 (T-084).
    expect(written).toEqual(['0', '1', '2', '3', '4', '5', '6', 'pong', '7', '8', '9', '10']);
    expect(v.find((m) => m.module.id === 'pong')!.lessons.map((l) => l.id)).toEqual(['6.5']);
    expect(v.find((m) => m.module.id === '6')!.lessons.map((l) => l.id)).not.toContain('6.5');
    const without10 = moduleViews(
      lessons.filter((l) => l.module !== 10),
      emptyProgress(),
    );
    expect(without10.filter((m) => m.status === 'unwritten').map((m) => m.module.id)).toEqual([
      '10',
    ]);
    expect(v.find((m) => m.module.id === 'pong')!.status).toBe('ahead');
    // Nothing done yet: the first module is where "continue" goes.
    expect(v[0]!.status).toBe('current');
    expect(v[1]!.status).toBe('ahead');
  });

  it('reflects stored progress', () => {
    const m0 = lessons.filter((l) => l.module === 0);
    let p = complete(emptyProgress(), ...m0, byId('2.1'));
    p.current = '1.2';
    p.lessons['1.2'] = emptyLessonProgress(byId('1.2'));
    const v = moduleViews(lessons, p);
    expect(v[0]).toMatchObject({ status: 'done', complete: m0.length });
    expect(v[1]).toMatchObject({ status: 'current', complete: 0 });
    expect(v[2]).toMatchObject({ status: 'started', complete: 1 });
    p = { ...p, current: null };
    expect(moduleViews(lessons, p)[1]!.status).toBe('current'); // first incomplete lesson
  });
});

describe('coverage', () => {
  it('lists all 56 instructions; "not yet" until the introducing lesson is complete', () => {
    const c = instructionCoverage(lessons, emptyProgress(), MNEMONICS);
    expect(c).toHaveLength(56);
    expect(c.every((x) => x.coverage === 'not-yet')).toBe(true);
    expect(c.find((x) => x.item === 'cpx')!.lesson!.id).toBe('2.2');
    expect(c.find((x) => x.item === 'adc')!.lesson!.id).toBe('3.1');
    expect(c.find((x) => x.item === 'jsr')!.lesson!.id).toBe('4.1');
    expect(c.find((x) => x.item === 'rti')!.lesson).toBeNull();
  });

  it('introduced when the lesson is complete, fluent when its review bank reached box 3', () => {
    const l22 = byId('2.2');
    let p = complete(emptyProgress(), l22);
    const cpx = () =>
      instructionCoverage(lessons, p, MNEMONICS).find((x) => x.item === 'cpx')!.coverage;
    expect(cpx()).toBe('introduced');
    const keys = l22.review.map((q) => cardKey(l22, q));
    for (const day of [12, 13]) for (const k of keys) p = recordReview(p, k, true, noon(day));
    expect(cpx()).toBe('fluent');
    p = recordReview(p, keys[0]!, false, noon(15));
    expect(cpx()).toBe('introduced');
  });

  it('landmarks follow the same rule', () => {
    const p = complete(emptyProgress(), byId('0.3'));
    const c = landmarkCoverage(lessons, p);
    expect(c.find((x) => x.item.address === 0xd020)!.coverage).toBe('introduced');
    expect(c.find((x) => x.item.address === 0x0400)!.coverage).toBe('not-yet');
    expect(c.find((x) => x.item.address === 0xd400)!.lesson?.id).toBe('9.1');
  });
});

describe('where you slow down', () => {
  it('lists exercises with the most check runs and the most-missed review questions', () => {
    const l23 = byId('2.3');
    const l24 = byId('2.4');
    let p = complete(emptyProgress(), l23, l24);
    p.lessons['2.3']!.exercises.modify!.attempts = 4;
    p.lessons['2.4']!.exercises.make = { ...emptyExerciseProgress(), attempts: 7 };
    p.lessons['2.4']!.exercises.run!.attempts = 2; // below the threshold
    const [q1, q2] = l23.review.map((q) => cardKey(l23, q));
    p = recordReview(p, q1!, false, noon(12));
    p = recordReview(p, q2!, false, noon(12));
    p = recordReview(p, q2!, false, noon(13));
    p = recordReview(p, q2!, true, noon(14));
    const s = slowSpots(lessons, p);
    expect(s.exercises.map((e) => [e.lesson.id, e.step, e.attempts, e.passed])).toEqual([
      ['2.4', 'make', 7, false],
      ['2.3', 'modify', 4, true],
    ]);
    expect(s.questions.map((q) => [cardKey(q.lesson, q.question), q.wrong, q.right])).toEqual([
      [q2, 2, 1],
      [q1, 1, 0],
    ]);
    expect(slowSpots(lessons, emptyProgress())).toEqual({ exercises: [], questions: [] });
  });
});
