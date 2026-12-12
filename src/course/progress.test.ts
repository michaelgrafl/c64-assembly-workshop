import { beforeAll, describe, expect, it } from 'vitest';
import type { CheckResult } from '../checks';
import { nodeRunner } from '../checks/runner-node';
import type { ProgramRunner } from '../checks';
import { assembleExercise, runCheckRequest } from './check-service';
import { loadCourse } from './content';
import type { Lesson } from './lesson';
import {
  PROGRESS_FORMAT,
  PROGRESS_VERSION,
  SOLUTION_AFTER_ATTEMPTS,
  ProgressError,
  canComplete,
  codeFor,
  completeStep,
  continueLesson,
  emptyProgress,
  exerciseProgress,
  exerciseStepFor,
  exportProgress,
  importProgress,
  lessonComplete,
  lessonProgress,
  lockPredictions,
  openLesson,
  parseGuess,
  parseProgress,
  recordCheckRun,
  revealHint,
  seeSolution,
  setCode,
  setGuess,
  setNotes,
  solutionUnlocked,
  updateLesson,
  type Progress,
} from './progress';
import { DAMAGED_KEY, PROGRESS_KEY, ProgressStore, memoryStorage } from './store';

const lessons = loadCourse();
const l23 = lessons.find((l) => l.id === '2.3')!;
const l24 = lessons.find((l) => l.id === '2.4')!;

const result = (id: string, status: CheckResult['status']): CheckResult => ({
  id,
  title: id,
  kind: 'memory',
  status,
  expected: '',
  detail: '',
});
const run = (passed: boolean) => ({
  passed,
  results: [result('top-row', passed ? 'pass' : 'fail')],
  diagnostics: [],
});

describe('progress', () => {
  it('starts each lesson at its first step with the starters', () => {
    const lp = lessonProgress(emptyProgress(), l23);
    expect(lp.step).toBe('recall');
    expect(codeFor(l23, lp, 'run')).toBe(l23.files['row.asm']);
    expect(codeFor(l23, lp, 'make')).toBe(l23.files['hearts.asm']);
  });

  it('shows the Run program on the reading steps', () => {
    expect(exerciseStepFor(l23, 'recall')).toBe('run');
    expect(exerciseStepFor(l23, 'predict')).toBe('run');
    expect(exerciseStepFor(l23, 'modify')).toBe('modify');
    expect(exerciseStepFor(l23, 'make')).toBe('make');
  });

  it('keeps code per exercise, and forgets code equal to the starter', () => {
    let p = updateLesson(emptyProgress(), l23, setCode(l23, 'modify', 'changed'));
    expect(codeFor(l23, lessonProgress(p, l23), 'modify')).toBe('changed');
    expect(codeFor(l23, lessonProgress(p, l23), 'run')).toBe(l23.files['row.asm']);
    p = updateLesson(p, l23, setCode(l23, 'modify', l23.files['row.asm']!));
    expect(lessonProgress(p, l23).code).toEqual({});
  });

  it('completes reading steps, but exercise steps only after their checks pass', () => {
    let p = updateLesson(emptyProgress(), l23, completeStep(l23, 'recall'));
    expect(lessonProgress(p, l23)).toMatchObject({ step: 'learn', done: ['recall'] });
    p = updateLesson(p, l23, (lp) => ({ ...lp, step: 'run' }));
    p = updateLesson(p, l23, completeStep(l23, 'run'));
    expect(lessonProgress(p, l23).step).toBe('run'); // not passed yet
    p = updateLesson(p, l23, recordCheckRun(l23, 'run', run(true)));
    expect(lessonProgress(p, l23).done).toEqual(['recall', 'run']);
    p = updateLesson(p, l23, completeStep(l23, 'run'));
    expect(lessonProgress(p, l23).step).toBe('modify');
  });

  it('locks predictions only with a number, and completes Predict when all are locked', () => {
    let p = updateLesson(emptyProgress(), l23, setGuess('loop-count', '40'));
    p = updateLesson(p, l23, setGuess('x-at-end', 'dunno'));
    p = updateLesson(p, l23, lockPredictions(l23));
    let lp = lessonProgress(p, l23);
    expect(lp.predictions['loop-count']).toEqual({ guess: '40', locked: true });
    expect(lp.predictions['x-at-end']!.locked).toBe(false);
    expect(canComplete(l23, lp, 'predict')).toBe(false);
    p = updateLesson(p, l23, setGuess('x-at-end', '$27'));
    p = updateLesson(p, l23, setGuess('loop-count', '41')); // locked: ignored
    p = updateLesson(p, l23, lockPredictions(l23));
    lp = lessonProgress(p, l23);
    expect(lp.predictions['loop-count']!.guess).toBe('40');
    expect(lp.done).toContain('predict');
  });

  it('parses guesses like lesson numbers', () => {
    expect(parseGuess('$28')).toBe(0x28);
    expect(parseGuess(' 0x28 ')).toBe(0x28);
    expect(parseGuess('40')).toBe(40);
    expect(parseGuess('%101')).toBe(5);
    expect(parseGuess('')).toBeNull();
    expect(parseGuess('4o')).toBeNull();
  });

  it('counts attempts and unlocks the solution after a few, or on a pass', () => {
    let p = emptyProgress();
    for (let i = 0; i < SOLUTION_AFTER_ATTEMPTS - 1; i++) {
      p = updateLesson(p, l24, recordCheckRun(l24, 'make', run(false)));
    }
    let e = exerciseProgress(lessonProgress(p, l24), 'make');
    expect(e.attempts).toBe(SOLUTION_AFTER_ATTEMPTS - 1);
    expect(solutionUnlocked(e)).toBe(false);
    p = updateLesson(p, l24, seeSolution('make'));
    expect(exerciseProgress(lessonProgress(p, l24), 'make').solutionSeen).toBe(false);
    p = updateLesson(p, l24, recordCheckRun(l24, 'make', run(false)));
    e = exerciseProgress(lessonProgress(p, l24), 'make');
    expect(solutionUnlocked(e)).toBe(true);
    expect(solutionUnlocked({ ...e, attempts: 1, passed: true })).toBe(true);
  });

  it('remembers revealed hints once each, in order', () => {
    let p = updateLesson(emptyProgress(), l24, revealHint('make', 2));
    p = updateLesson(p, l24, revealHint('make', 0));
    p = updateLesson(p, l24, revealHint('make', 2));
    expect(exerciseProgress(lessonProgress(p, l24), 'make').hints).toEqual([2, 0]);
  });

  it('is complete when every exercise passed', () => {
    let p = emptyProgress();
    for (const s of ['run', 'modify'] as const) {
      p = updateLesson(p, l23, recordCheckRun(l23, s, run(true)));
    }
    expect(lessonComplete(l23, p.lessons['2.3'])).toBe(false);
    p = updateLesson(p, l23, recordCheckRun(l23, 'make', run(true)));
    expect(lessonComplete(l23, p.lessons['2.3'])).toBe(true);
  });

  it('continues with the lesson opened last, else the first incomplete one', () => {
    expect(continueLesson(lessons, emptyProgress())?.id).toBe(lessons[0]!.id);
    const p = openLesson(emptyProgress(), l24, 'make');
    expect(continueLesson(lessons, p)?.id).toBe('2.4');
    expect(lessonProgress(p, l24).step).toBe('make');
    expect(openLesson(p, l24, 'nonsense' as never).lessons['2.4']!.step).toBe('make');
  });
});

describe('export and import', () => {
  const sample = (): Progress => {
    let p = openLesson(emptyProgress(), l23, 'make', 1);
    p = updateLesson(p, l23, setCode(l23, 'make', '; mine'), 2);
    p = updateLesson(p, l23, setNotes('X counts from 0'), 3);
    p = updateLesson(p, l23, recordCheckRun(l23, 'make', run(false)), 4);
    return p;
  };

  it('round-trips', () => {
    const p = sample();
    const text = exportProgress(p, new Date('2026-12-12T10:00:00Z'));
    expect(JSON.parse(text)).toMatchObject({ format: PROGRESS_FORMAT, version: PROGRESS_VERSION });
    expect(importProgress(text)).toEqual(p);
  });

  it('rejects files that are not progress, or from a newer app', () => {
    expect(() => importProgress('nope')).toThrow(ProgressError);
    expect(() => importProgress('[]')).toThrow(/not a progress file/);
    expect(() => importProgress('{"format":"other","version":1}')).toThrow(/format "other"/);
    expect(() => importProgress('{"lessons":{}}')).toThrow(/no version/);
    expect(() => importProgress('{"version":99}')).toThrow(/newer version/);
  });

  it('drops malformed entries but keeps the rest', () => {
    const p = parseProgress({
      version: 1,
      current: '2.3',
      lessons: {
        '2.3': {
          step: 'bogus',
          done: ['run', 'bogus', 'recall'],
          code: { make: '; x', other: 'y', run: 5 },
          predictions: { a: { guess: '$28', locked: true }, b: 7 },
          exercises: { make: { attempts: -1, passed: 'yes', hints: [1, 1, 'x'] }, nope: {} },
          notes: 3,
          extra: true,
        },
        '2.4': 'garbage',
      },
    });
    expect(p.lessons['2.3']).toEqual({
      step: 'recall',
      done: ['recall', 'run'],
      code: { make: '; x' },
      predictions: { a: { guess: '$28', locked: true } },
      exercises: { make: { attempts: 0, passed: false, hints: [1], solutionSeen: false } },
      notes: '',
      updated: 0,
    });
    expect(p.lessons['2.4']!.step).toBe('recall');
  });
});

describe('ProgressStore', () => {
  it('saves every change and loads it again', () => {
    const storage = memoryStorage();
    const store = new ProgressStore(storage);
    let calls = 0;
    store.subscribe(() => calls++);
    store.update((p) => openLesson(p, l24, 'modify'));
    expect(calls).toBe(1);
    const again = new ProgressStore(storage);
    expect(again.get()).toEqual(store.get());
    expect(again.get().current).toBe('2.4');
  });

  it('keeps unreadable saved progress aside instead of overwriting it', () => {
    const storage = memoryStorage({ [PROGRESS_KEY]: '{"version": 42}' });
    const store = new ProgressStore(storage);
    expect(store.loadError).toMatch(/newer version/);
    expect(store.get()).toEqual(emptyProgress());
    expect(storage.data.get(DAMAGED_KEY)).toBe('{"version": 42}');
  });

  it('reports a storage that refuses to save, and keeps working', () => {
    const store = new ProgressStore({
      getItem: () => null,
      setItem: () => {
        throw new Error('quota exceeded');
      },
    });
    store.update((p) => openLesson(p, l23));
    expect(store.get().current).toBe('2.3');
    expect(store.saveError).toMatch(/quota exceeded/);
  });
});

describe('check service', () => {
  let runner: ProgramRunner;
  beforeAll(async () => {
    runner = await nodeRunner();
  });
  const solution = (l: Lesson, s: 'modify' | 'make') => l.files[l.exercises[s]!.solution]!;

  it('fails the 2.4 Make starter with the right checks and passes its solution', () => {
    const fail = runCheckRequest(runner, lessons, {
      lesson: '2.4',
      step: 'make',
      code: l24.files['colour.asm']!,
      measure: false,
    });
    expect(fail.passed).toBe(false);
    const failing = fail.results.filter((r) => r.status === 'fail').map((r) => r.id);
    expect(failing).toEqual(['white', 'rest']);
    expect(fail.results.find((r) => r.id === 'white')!.detail).toMatch(
      /\$D800.*\$0E, expected \$01/,
    );
    const pass = runCheckRequest(runner, lessons, {
      lesson: '2.4',
      step: 'make',
      code: solution(l24, 'make'),
      measure: false,
    });
    expect(pass.passed).toBe(true);
    expect(pass.ms).toBeGreaterThanOrEqual(0);
  });

  it('checks the same bytes the visible run launches', () => {
    const code = l23.files['row.asm']!;
    const res = runCheckRequest(runner, lessons, {
      lesson: '2.3',
      step: 'run',
      code,
      measure: true,
    });
    expect([...res.prg!]).toEqual([...assembleExercise(l23, 'run', code).prg!]);
    expect(res.measured).toEqual([
      { id: 'loop-count', actual: 40 },
      { id: 'x-at-end', actual: 0x28 },
    ]);
  });

  it('reports the learner diagnostics, not the stub', () => {
    const res = runCheckRequest(runner, lessons, {
      lesson: '2.3',
      step: 'make',
      code: '        * = $0810\nloop:   bne lop\n        rts\n',
      measure: false,
    });
    expect(res.passed).toBe(false);
    expect(res.results[0]!.status).toBe('fail');
    expect(res.diagnostics.map((d) => [d.file, d.code])).toEqual([
      ['hearts.asm', 'undefined-symbol'],
    ]);
    expect(res.prg).toBeNull();
  });
});

describe('hint order', () => {
  it('offers hints keyed to failing checks first, then general ones, each once', async () => {
    const { applicableHints, nextHint } = await import('./progress');
    const e = l24.exercises.make!;
    const results = [result('top-row', 'pass'), result('white', 'fail'), result('rest', 'fail')];
    // hints: 0 keyed white, 1 keyed rest, 2 general, 3 keyed undefined-symbol
    expect(applicableHints(e, results, [])).toEqual([0, 1, 2]);
    expect(applicableHints(e, [], ['undefined-symbol'])).toEqual([3, 2]);
    let lp = lessonProgress(emptyProgress(), l24);
    const ep = () => exerciseProgress(lp, 'make');
    expect(nextHint(e, ep(), results, [])).toBe(0);
    lp = revealHint('make', 0)(lp);
    expect(nextHint(e, ep(), results, [])).toBe(1);
    lp = revealHint('make', 1)(revealHint('make', 2)(lp));
    expect(nextHint(e, ep(), results, [])).toBeNull();
  });
});
