import { beforeAll, describe, expect, it } from 'vitest';
import type { CheckResult } from '../checks';
import { nodeRunner } from '../checks/runner-node';
import type { ProgramRunner } from '../checks';
import { assembleExercise, runCheckRequest } from './check-service';
import { loadCourse } from './content';
import type { Lesson, Step } from './lesson';
import { answerText } from './questions';
import { recordReview } from './review';
import {
  PROGRESS_FORMAT,
  PROGRESS_VERSION,
  SCRATCH_STARTER,
  SOLUTION_AFTER_ATTEMPTS,
  ProgressError,
  answerQuiz,
  canComplete,
  codeFor,
  completeStep,
  continueLesson,
  emptyProgress,
  exerciseProgress,
  exerciseStepFor,
  exportProgress,
  filesFor,
  importProgress,
  lessonComplete,
  lessonProgress,
  lockPredictions,
  openLesson,
  parseGuess,
  parseProgress,
  quizFor,
  quizSettled,
  recordCheckRun,
  revealHint,
  revealQuiz,
  scratchCode,
  seeSolution,
  setCode,
  setGuess,
  setNotes,
  setQuizInput,
  setFiles,
  setScratch,
  solutionUnlocked,
  updateLesson,
  type LessonUpdate,
  type Progress,
} from './progress';
import { loadFixtures } from './fixtures';
import { DAMAGED_KEY, PROGRESS_KEY, ProgressStore, memoryStorage } from './store';

const lessons = loadCourse();
const l23 = lessons.find((l) => l.id === '2.3')!;
const l24 = lessons.find((l) => l.id === '2.4')!;
const l01 = lessons.find((l) => l.id === '0.1')!;

/** Answer every quiz question of `step` right. */
const answerStep =
  (lesson: Lesson, step: Step): LessonUpdate =>
  (lp) =>
    quizFor(lesson, step).reduce((x, q) => answerQuiz(lesson, q, answerText(q))(x), lp);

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
    expect(lessonProgress(p, l23).step).toBe('recall'); // its questions are not answered yet
    p = updateLesson(p, l23, answerStep(l23, 'recall'));
    p = updateLesson(p, l23, completeStep(l23, 'recall'));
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
    expect(lessonComplete(l23, p.lessons['2.3'])).toBe(false); // the Recall questions are open
    p = updateLesson(p, l23, answerStep(l23, 'recall'));
    expect(lessonComplete(l23, p.lessons['2.3'])).toBe(true);
  });

  it('judges quiz answers, allows retries, and keeps how many tries it took', () => {
    const [q1, q2] = quizFor(l23, 'recall');
    let p = updateLesson(emptyProgress(), l23, setQuizInput(q1!.id, 'nonsense'));
    expect(lessonProgress(p, l23).quiz?.[q1!.id]).toEqual({
      answer: 'nonsense',
      tries: 0,
      right: false,
      revealed: false,
    });
    p = updateLesson(p, l23, answerQuiz(l23, q1!, 'nonsense'));
    p = updateLesson(p, l23, revealQuiz(l23, q2!.id)); // never tried: cannot give up
    let lp = lessonProgress(p, l23);
    expect(lp.quiz?.[q1!.id]).toMatchObject({ tries: 1, right: false });
    expect(quizSettled(lp, q1!.id)).toBe(false);
    expect(lp.quiz?.[q2!.id]).toBeUndefined();
    p = updateLesson(p, l23, answerQuiz(l23, q1!, answerText(q1!)));
    p = updateLesson(p, l23, answerQuiz(l23, q1!, 'nonsense')); // settled: ignored
    p = updateLesson(p, l23, setQuizInput(q1!.id, 'changed')); // settled: ignored
    lp = lessonProgress(p, l23);
    expect(lp.quiz?.[q1!.id]).toEqual({
      answer: answerText(q1!),
      tries: 2,
      right: true,
      revealed: false,
    });
    p = updateLesson(p, l23, answerQuiz(l23, q2!, 'nonsense'));
    p = updateLesson(p, l23, revealQuiz(l23, q2!.id));
    lp = lessonProgress(p, l23);
    expect(lp.quiz?.[q2!.id]).toMatchObject({ right: false, revealed: true });
    expect(quizSettled(lp, q2!.id)).toBe(true);
  });

  it('marks a step done when its last question is settled', () => {
    const qs = quizFor(l23, 'recall');
    let p = updateLesson(emptyProgress(), l23, (lp) =>
      qs.slice(0, -1).reduce((x, q) => answerQuiz(l23, q, answerText(q))(x), lp),
    );
    expect(lessonProgress(p, l23).done).toEqual([]);
    p = updateLesson(p, l23, answerQuiz(l23, qs.at(-1)!, 'nonsense'));
    p = updateLesson(p, l23, revealQuiz(l23, qs.at(-1)!.id));
    expect(lessonProgress(p, l23).done).toEqual(['recall']);
    expect(lessonProgress(p, l23).step).toBe('recall'); // Continue moves on, not the answer
  });

  it('completes a lesson without exercises when its quiz is answered', () => {
    expect(exerciseStepFor(l01, 'learn')).toBeNull();
    let p = openLesson(emptyProgress(), l01);
    expect(lessonComplete(l01, p.lessons['0.1'])).toBe(false);
    expect(canComplete(l01, lessonProgress(p, l01), 'learn')).toBe(false);
    p = updateLesson(p, l01, answerStep(l01, 'learn'));
    const lp = lessonProgress(p, l01);
    expect(lp.done).toEqual(['learn']);
    expect(lessonComplete(l01, lp)).toBe(true);
    expect(continueLesson(lessons, { ...p, current: null })?.id).toBe('0.2');
  });

  it('keeps a scratchpad for a lesson with nothing to run', () => {
    let p = updateLesson(emptyProgress(), l01, setScratch('lda #1'));
    expect(scratchCode(lessonProgress(p, l01))).toBe('lda #1');
    p = updateLesson(p, l01, setScratch(SCRATCH_STARTER));
    expect(lessonProgress(p, l01).scratch).toBeUndefined();
    expect(scratchCode(lessonProgress(p, l01))).toBe(SCRATCH_STARTER);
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
    p = updateLesson(p, l23, answerQuiz(l23, quizFor(l23, 'recall')[0]!, '0'), 5);
    p = updateLesson(p, l01, setScratch('lda #$28'), 6);
    return p;
  };

  it('keeps review cards (T-009) next to quiz answers and the scratchpad (T-021), version 1', () => {
    const p = recordReview(sample(), '2.3/x-after-40', true, new Date(2026, 11, 12, 12).getTime());
    expect(p.version).toBe(1);
    const back = importProgress(exportProgress(p));
    expect(back.review?.cards['2.3/x-after-40']).toMatchObject({ box: 2, right: 1 });
    expect(back.lessons['2.3']!.quiz).toEqual(p.lessons['2.3']!.quiz);
    expect(back.lessons['0.1']!.scratch).toBe('lda #$28');
    // A version 1 document from before either feature still loads, without the optional fields.
    const old = structuredClone(p) as unknown as Record<string, unknown>;
    delete old.review;
    for (const lp of Object.values(old.lessons as Record<string, Record<string, unknown>>)) {
      delete lp.quiz;
      delete lp.scratch;
    }
    const loaded = parseProgress(old);
    expect(loaded.review).toBeUndefined();
    expect(loaded.lessons['2.3']!.quiz).toBeUndefined();
    expect(loaded.lessons['2.3']!.code.make).toBe('; mine');
  });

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
          quiz: { c8: { answer: '200', tries: 2, right: true }, bad: 5, q: { tries: 1 } },
          scratch: 7,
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
      quiz: { c8: { answer: '200', tries: 2, right: true, revealed: false } },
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
      /\$D800.*\$0E \(light blue\), expected \$01 \(white\)/,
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

describe('several files per exercise (T-071, ADR-0019)', () => {
  const l290 = loadFixtures().find((l) => l.id === '2.90')!;

  it('loads a version 1 document as the app before T-071 wrote it, with the same meaning', () => {
    // Saved by the app as it was for modules 0 to 2: code is the starter file's text.
    const stored = {
      version: 1,
      current: '2.3',
      lessons: {
        '2.3': {
          step: 'make',
          done: ['recall', 'learn', 'predict', 'run', 'modify'],
          code: { make: '; my hearts\n        * = $0810\n        rts\n' },
          predictions: { 'x-after': { guess: '$28', locked: true } },
          exercises: { run: { attempts: 1, passed: true, hints: [], solutionSeen: false } },
          quiz: {},
          notes: 'X counts from 0',
          updated: 1765500000000,
        },
      },
      review: { cards: {} },
    };
    const p = parseProgress(JSON.parse(JSON.stringify(stored)));
    const lp = p.lessons['2.3']!;
    expect(lp.files).toBeUndefined();
    expect(codeFor(l23, lp, 'make')).toBe(stored.lessons['2.3'].code.make);
    const make = l23.exercises.make!;
    expect(filesFor(l23, lp, 'make')).toEqual({ [make.starter]: stored.lessons['2.3'].code.make });
    expect(filesFor(l23, lp, 'run')).toEqual({
      [l23.exercises.run!.starter]: codeFor(l23, lp, 'run'),
    });
    // And it is saved back without new fields.
    expect(importProgress(exportProgress(p)).lessons['2.3']).toEqual(lp);
  });

  it('stores the other files only when they differ from the starters', () => {
    let p = emptyProgress();
    const start = filesFor(l290, lessonProgress(p, l290), 'run');
    p = updateLesson(p, l290, setFiles(l290, 'run', { ...start, 'colours.asm': '; changed\n' }));
    expect(p.lessons['2.90']!.files).toEqual({ run: { 'colours.asm': '; changed\n' } });
    expect(p.lessons['2.90']!.code).toEqual({});
    p = updateLesson(p, l290, setFiles(l290, 'run', start));
    expect(p.lessons['2.90']!.files).toBeUndefined();
    // Deleting every other file is a change; library files are never stored.
    p = updateLesson(
      p,
      l290,
      setFiles(l290, 'run', { 'main.asm': '; one\n', 'names.asm': 'x = 1\n' }),
    );
    expect(p.lessons['2.90']!.files).toEqual({ run: {} });
    expect(p.lessons['2.90']!.code).toEqual({ run: '; one\n' });
    expect(filesFor(l290, p.lessons['2.90']!, 'run')).toEqual({ 'main.asm': '; one\n' });
  });

  it('keeps the files and their tab order through export, import and a reload', () => {
    let p = emptyProgress();
    p = updateLesson(
      p,
      l290,
      setFiles(l290, 'make', {
        'rows.asm': '; entry\n',
        'zz.asm': '; added first\n',
        'fill.asm': '; fill\n',
      }),
    );
    const back = importProgress(exportProgress(p));
    expect(back).toEqual(p);
    expect(Object.keys(filesFor(l290, back.lessons['2.90']!, 'make'))).toEqual([
      'rows.asm',
      'zz.asm',
      'fill.asm',
    ]);
    const storage = memoryStorage();
    new ProgressStore(storage).set(p);
    expect(new ProgressStore(storage).get()).toEqual(p);
  });

  it('drops malformed file entries', () => {
    const p = parseProgress({
      version: 1,
      current: null,
      lessons: { x: { files: { run: { 'a.asm': 'ok', 'b.asm': 5 }, nope: {}, make: 'bad' } } },
    });
    expect(p.lessons.x!.files).toEqual({ run: { 'a.asm': 'ok' } });
  });
});
