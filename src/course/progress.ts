// The learner's progress: code per lesson and step, steps done, prediction answers, attempts,
// hints revealed, notes. Pure TS: the state is plain JSON, changed only by the functions below
// (each returns a new object), stored by ProgressStore (store.ts) through a small storage adapter.
//
// The stored shape carries a version number. Later tickets (review queue, course map) extend it:
// add optional fields where you can (old data stays valid), otherwise bump PROGRESS_VERSION and
// add a step to `migrate`. The shape is documented in docs/progress-format.md.

import type { Diagnostic } from '../assembler';
import type { CheckResult } from '../checks';
import { hintsFor } from './exercise';
import { libraryFiles, starterFiles, withoutFile, type ExerciseFile } from './files';
import { checkAnswer, type Question } from './questions';
import {
  EXERCISE_STEPS,
  STEPS,
  type Exercise,
  type ExerciseStep,
  type Lesson,
  type Step,
} from './lesson';
import { cleanReview, type ReviewState } from './review';

export const PROGRESS_VERSION = 1;
/** Marks an exported file, so importing some other JSON file gives a clear message. */
export const PROGRESS_FORMAT = 'c64-assembly-workshop/progress';
/** Failed check runs before the reference solution of a Modify or Make exercise unlocks. */
export const SOLUTION_AFTER_ATTEMPTS = 3;

export interface PredictionAnswer {
  /** What the learner typed, e.g. "$27" or "40". */
  guess: string;
  /** Locked in: the guess can no longer change and the machine's value may be revealed. */
  locked: boolean;
}

/** The learner's answer to a quiz question (`lesson.quiz`), judged when they press Check. */
export interface QuizAnswer {
  /** What the learner typed or chose last. */
  answer: string;
  /** Answers judged so far, the right one included: 1 with `right` means right first time. */
  tries: number;
  /** The last judged answer was right. */
  right: boolean;
  /** The learner gave up and had the answer shown (possible after a wrong try). */
  revealed: boolean;
}

export interface ExerciseProgress {
  /** Check runs (each "Assemble & run" of this exercise). */
  attempts: number;
  /** All checks passed at least once. */
  passed: boolean;
  /** Indexes into the exercise's `hints`, in the order the learner revealed them. */
  hints: number[];
  /** The learner opened the reference solution. */
  solutionSeen: boolean;
  /** Results of the latest check run, shown again after a reload. */
  results?: CheckResult[];
  /** Assembler diagnostic codes of the latest check run (hints can be keyed to them). */
  diagnostics?: string[];
}

export interface LessonProgress {
  /** The step the learner is on. */
  step: Step;
  /** Steps completed, in lesson-loop order. */
  done: Step[];
  /**
   * The learner's code per exercise: the text of its entry file (the starter); missing means the
   * starter, unchanged.
   */
  code: Partial<Record<ExerciseStep, string>>;
  /**
   * T-071 (ADR-0019): the learner's other editable files per exercise, every file but the entry,
   * in tab order (file name → text). Missing means the exercise's other starter files, unchanged.
   * Read-only library files are never stored. Missing in older data.
   */
  files?: Partial<Record<ExerciseStep, Record<string, string>>>;
  /** By prediction id. */
  predictions: Record<string, PredictionAnswer>;
  exercises: Partial<Record<ExerciseStep, ExerciseProgress>>;
  /**
   * T-073 (ADR-0021): in a project, each milestone's test runs, by milestone id. The project's
   * files are `code.make` and `files.make`. Missing in older data and in other lessons.
   */
  milestones?: Record<string, ExerciseProgress>;
  /** By question id: answers to the lesson's quiz questions. Missing in older data. */
  quiz?: Record<string, QuizAnswer>;
  /**
   * The editor's text in a lesson with nothing to run (a quiz-only lesson such as 0.1), where the
   * editor is a scratchpad. Missing means SCRATCH_STARTER.
   */
  scratch?: string;
  /** Free text, the learner's own. */
  notes: string;
  /** Last change, ms since 1970. */
  updated: number;
}

export interface Progress {
  version: typeof PROGRESS_VERSION;
  /** The lesson opened last, for "continue where you left off". */
  current: string | null;
  /** By lesson id ("2.3"). */
  lessons: Record<string, LessonProgress>;
  /** The review queue's state (T-009, review.ts). Missing until the first review answer. */
  review?: ReviewState;
  /** The sprite editor's drawings (T-074), in the learner's order. Missing until the first one. */
  sprites?: SpriteDrawing[];
  /** The character-set editor's sets (T-075), in the learner's order. Missing until the first one. */
  charsets?: CharsetDrawing[];
}

export function emptyProgress(): Progress {
  return { version: PROGRESS_VERSION, current: null, lessons: {} };
}

export function emptyLessonProgress(lesson?: Lesson): LessonProgress {
  return {
    step: lesson?.sections[0]?.step ?? 'recall',
    done: [],
    code: {},
    predictions: {},
    exercises: {},
    notes: '',
    updated: 0,
  };
}

export function emptyExerciseProgress(): ExerciseProgress {
  return { attempts: 0, passed: false, hints: [], solutionSeen: false };
}

// ---- reading -------------------------------------------------------------------------------

export function lessonProgress(p: Progress, lesson: Lesson): LessonProgress {
  return p.lessons[lesson.id] ?? emptyLessonProgress(lesson);
}

export function exerciseProgress(lp: LessonProgress, step: ExerciseStep): ExerciseProgress {
  return lp.exercises[step] ?? emptyExerciseProgress();
}

/** The steps a lesson has, in order. */
export function lessonSteps(lesson: Lesson): Step[] {
  return lesson.sections.map((s) => s.step);
}

export function isExerciseStep(step: Step): step is ExerciseStep {
  return (EXERCISE_STEPS as readonly string[]).includes(step);
}

/**
 * The exercise whose code the editor shows on `step`: the step's own exercise, or for Recall,
 * Learn and Predict the next exercise in the lesson (normally Run: "read the program before you
 * run it"). Null in a lesson without exercises (quiz only, e.g. 0.1): the editor is a scratchpad.
 */
export function exerciseStepFor(lesson: Lesson, step: Step): ExerciseStep | null {
  if (isExerciseStep(step) && lesson.exercises[step]) return step;
  const from = STEPS.indexOf(step);
  const later = EXERCISE_STEPS.find((s) => STEPS.indexOf(s) >= from && lesson.exercises[s]);
  return later ?? EXERCISE_STEPS.find((s) => lesson.exercises[s]) ?? null;
}

/** File name of the scratchpad, the editor's file in a lesson with nothing to run. */
export const SCRATCH_FILE = 'scratch.asm';

/** What the scratchpad holds until the learner changes it. */
export const SCRATCH_STARTER = `; Scratchpad: this lesson has nothing to
; run or check. What you write is kept.
; The bytes next to each line show how
; the assembler stores it: try numbers in
; hex, binary and decimal.
        * = $0810

        lda #40         ; 40 in decimal
        lda #$28        ; the same number in hex
        lda #%00101000  ; and in binary
        rts
`;

/** The scratchpad's text in a lesson with nothing to run. */
export function scratchCode(lp: LessonProgress): string {
  return lp.scratch ?? SCRATCH_STARTER;
}

/** The quiz questions shown on `step` (none for most steps). */
export function quizFor(lesson: Lesson, step: Step): Question[] {
  return lesson.quiz[step] ?? [];
}

/** A question is settled when it was answered right, or its answer was shown. */
export function quizSettled(lp: LessonProgress, id: string): boolean {
  const a = lp.quiz?.[id];
  return a !== undefined && (a.right || a.revealed);
}

/** Every quiz question of `step` is settled. */
function stepQuizSettled(lesson: Lesson, lp: LessonProgress, step: Step): boolean {
  return quizFor(lesson, step).every((q) => quizSettled(lp, q.id));
}

/** The learner's code for an exercise (the starter until they change it). */
export function codeFor(lesson: Lesson, lp: LessonProgress, step: ExerciseStep): string {
  const saved = lp.code[step];
  if (saved !== undefined) return saved;
  const e = lesson.exercises[step];
  if (!e) throw new Error(`lesson ${lesson.id} has no ${step} exercise`);
  return lesson.files[e.starter] ?? '';
}

/**
 * The learner's editable files of an exercise, in tab order with the entry (the starter) first:
 * what they changed, else the lesson's starter files (T-071).
 */
export function filesFor(
  lesson: Lesson,
  lp: LessonProgress,
  step: ExerciseStep,
): Record<string, string> {
  const e = lesson.exercises[step];
  if (!e) throw new Error(`lesson ${lesson.id} has no ${step} exercise`);
  const others = withoutFile(starterFiles(lesson, e), e.starter);
  return { [e.starter]: codeFor(lesson, lp, step), ...(lp.files?.[step] ?? others) };
}

/** Every file of the exercise as the editor shows it: the learner's, then the library's. */
export function exerciseFiles(
  lesson: Lesson,
  lp: LessonProgress,
  step: ExerciseStep,
): ExerciseFile[] {
  const e = lesson.exercises[step]!;
  const own = Object.entries(filesFor(lesson, lp, step)).map(([name, text]) => ({
    name,
    text,
    readOnly: false,
  }));
  const lib = Object.entries(libraryFiles(lesson, e)).map(([name, text]) => ({
    name,
    text,
    readOnly: true,
  }));
  return [...own, ...lib];
}

export function nextStep(lesson: Lesson, step: Step): Step | null {
  const steps = lessonSteps(lesson);
  return steps[steps.indexOf(step) + 1] ?? null;
}

/**
 * A lesson is complete when every exercise in it has passed and every quiz question is settled
 * (answered right or shown). A lesson without exercises is complete when its quiz is.
 */
export function lessonComplete(lesson: Lesson, lp: LessonProgress | undefined): boolean {
  if (!lp) return false;
  if (lesson.project) {
    // T-073: a project is complete when every milestone has passed.
    return lesson.project.milestones.every((m) => lp.milestones?.[m.id]?.passed === true);
  }
  return (
    EXERCISE_STEPS.every((s) => !lesson.exercises[s] || lp.exercises[s]?.passed === true) &&
    lessonSteps(lesson).every((s) => stepQuizSettled(lesson, lp, s))
  );
}

/**
 * May the learner finish `step` and go on? Exercise steps need their checks to pass, Predict
 * needs every prediction locked in, and a step with quiz questions needs each one settled.
 * Reading steps without questions can always be finished.
 */
export function canComplete(lesson: Lesson, lp: LessonProgress, step: Step): boolean {
  if (!stepQuizSettled(lesson, lp, step)) return false;
  if (isExerciseStep(step) && lesson.exercises[step]) {
    return exerciseProgress(lp, step).passed;
  }
  if (step === 'predict') return lesson.predictions.every((p) => lp.predictions[p.id]?.locked);
  return true;
}

/** The reference solution may be shown: the exercise passed, or it failed often enough. */
export function solutionUnlocked(e: ExerciseProgress): boolean {
  return e.passed || e.attempts >= SOLUTION_AFTER_ATTEMPTS;
}

/** Where "continue" goes: the lesson opened last, else the first lesson not complete. */
export function continueLesson(lessons: readonly Lesson[], p: Progress): Lesson | null {
  const current = p.current ? lessons.find((l) => l.id === p.current) : undefined;
  if (current) return current;
  return lessons.find((l) => !lessonComplete(l, p.lessons[l.id])) ?? lessons[0] ?? null;
}

/**
 * The hints that apply to the latest check run, as indexes into `e.hints`, in reveal order
 * (`hintsFor`: keyed to a failing check or a reported diagnostic first, then the general ones).
 */
export function applicableHints(
  e: Exercise,
  results: readonly CheckResult[],
  diagnosticCodes: readonly string[],
): number[] {
  // hintsFor only looks at a diagnostic's code and file; stored progress keeps just the codes.
  const diagnostics = diagnosticCodes.map((code) => ({ code, file: '' }) as unknown as Diagnostic);
  return hintsFor(e, results, diagnostics).map((h) => e.hints.indexOf(h));
}

/** The next hint to reveal, or null when every applicable hint is shown. */
export function nextHint(
  e: Exercise,
  ep: ExerciseProgress,
  results: readonly CheckResult[],
  diagnosticCodes: readonly string[],
): number | null {
  return applicableHints(e, results, diagnosticCodes).find((i) => !ep.hints.includes(i)) ?? null;
}

/**
 * Parse a prediction guess the way lessons write numbers: `$28`, `%101`, `40`. Also accepts
 * `0x28`. Returns null for anything else.
 */
export function parseGuess(text: string): number | null {
  const t = text.trim().toLowerCase();
  let m: RegExpExecArray | null;
  if ((m = /^(?:\$|0x)([0-9a-f]+)$/.exec(t))) return parseInt(m[1]!, 16);
  if ((m = /^%([01]+)$/.exec(t))) return parseInt(m[1]!, 2);
  if (/^[0-9]+$/.test(t)) return parseInt(t, 10);
  return null;
}

// ---- changing --------------------------------------------------------------------------------

/** A change to one lesson's progress; apply it with `updateLesson`. */
export type LessonUpdate = (lp: LessonProgress) => LessonProgress;

/** Apply `f` to one lesson's progress. `now` stamps `updated`. */
export function updateLesson(
  p: Progress,
  lesson: Lesson,
  f: LessonUpdate,
  now = Date.now(),
): Progress {
  const lp = f(lessonProgress(p, lesson));
  return { ...p, lessons: { ...p.lessons, [lesson.id]: { ...lp, updated: now } } };
}

function updateExercise(
  lp: LessonProgress,
  step: ExerciseStep,
  f: (e: ExerciseProgress) => ExerciseProgress,
): LessonProgress {
  return { ...lp, exercises: { ...lp.exercises, [step]: f(exerciseProgress(lp, step)) } };
}

function withDone(lesson: Lesson, done: readonly Step[], step: Step): Step[] {
  const set = new Set([...done, step]);
  return lessonSteps(lesson).filter((s) => set.has(s));
}

/** Open a lesson (and optionally a step): it becomes the one to continue with. */
export function openLesson(p: Progress, lesson: Lesson, step?: Step, now = Date.now()): Progress {
  const valid = step && lessonSteps(lesson).includes(step) ? step : undefined;
  const next = valid ? updateLesson(p, lesson, (lp) => ({ ...lp, step: valid }), now) : p;
  return { ...next, current: lesson.id };
}

export const goToStep =
  (lesson: Lesson, step: Step): LessonUpdate =>
  (lp) =>
    lessonSteps(lesson).includes(step) ? { ...lp, step } : lp;

/** Mark `step` done (if it can be) and move to the next step. */
export const completeStep =
  (lesson: Lesson, step: Step): LessonUpdate =>
  (lp) => {
    if (!canComplete(lesson, lp, step)) return lp;
    return { ...lp, done: withDone(lesson, lp.done, step), step: nextStep(lesson, step) ?? step };
  };

export const setCode =
  (lesson: Lesson, step: ExerciseStep, code: string): LessonUpdate =>
  (lp) => {
    const starter = lesson.files[lesson.exercises[step]?.starter ?? ''];
    const next = { ...lp.code };
    if (code === starter) delete next[step];
    else next[step] = code;
    return { ...lp, code: next };
  };

const sameRecord = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && a[k] === b[k]);
};

/**
 * Set all the learner's editable files of an exercise (entry first or anywhere, under the
 * starter's name; library files are ignored). Stored as `code` (the entry) and `files` (the rest,
 * in the given order), each left out when it equals the starter (ADR-0019).
 */
export const setFiles =
  (lesson: Lesson, step: ExerciseStep, files: Record<string, string>): LessonUpdate =>
  (lp) => {
    const e = lesson.exercises[step];
    if (!e) return lp;
    const library = new Set(e.library ?? []);
    const entry = files[e.starter];
    const others: Record<string, string> = {};
    for (const [name, text] of Object.entries(files))
      if (name !== e.starter && !library.has(name)) others[name] = text;
    const starterOthers = withoutFile(starterFiles(lesson, e), e.starter);
    const next = setCode(lesson, step, entry ?? lesson.files[e.starter] ?? '')(lp);
    const stored = { ...next.files };
    if (sameRecord(others, starterOthers)) delete stored[step];
    else stored[step] = others;
    const out: LessonProgress = { ...next, files: stored };
    if (Object.keys(stored).length === 0) delete out.files;
    return out;
  };

export const setScratch =
  (code: string): LessonUpdate =>
  (lp) => {
    const next = { ...lp };
    if (code === SCRATCH_STARTER) delete next.scratch;
    else next.scratch = code;
    return next;
  };

function updateQuiz(lp: LessonProgress, id: string, f: (a: QuizAnswer) => QuizAnswer) {
  const a = lp.quiz?.[id] ?? { answer: '', tries: 0, right: false, revealed: false };
  return { ...lp, quiz: { ...lp.quiz, [id]: f(a) } };
}

/** The step a quiz question belongs to. */
function quizStep(lesson: Lesson, id: string): Step | undefined {
  return lessonSteps(lesson).find((s) => quizFor(lesson, s).some((q) => q.id === id));
}

/**
 * Mark the step of question `id` done once nothing else holds it up (all its questions settled,
 * and for reading steps nothing more is asked), as locking predictions does for Predict.
 */
function doneIfSettled(lesson: Lesson, id: string, lp: LessonProgress): LessonProgress {
  const step = quizStep(lesson, id);
  if (!step || isExerciseStep(step) || !canComplete(lesson, lp, step)) return lp;
  return { ...lp, done: withDone(lesson, lp.done, step) };
}

/** The learner types an answer. A settled question keeps its answer. */
export const setQuizInput =
  (id: string, text: string): LessonUpdate =>
  (lp) =>
    quizSettled(lp, id) ? lp : updateQuiz(lp, id, (a) => ({ ...a, answer: text }));

/** Judge the learner's answer to quiz question `q` (with `checkAnswer`) and record it. */
export const answerQuiz =
  (lesson: Lesson, q: Question, input: string): LessonUpdate =>
  (lp) => {
    if (quizSettled(lp, q.id)) return lp;
    const right = checkAnswer(q, input);
    const next = updateQuiz(lp, q.id, (a) => ({
      ...a,
      answer: input,
      tries: a.tries + 1,
      right,
    }));
    return doneIfSettled(lesson, q.id, next);
  };

/** Show the answer of a question the learner got wrong at least once. */
export const revealQuiz =
  (lesson: Lesson, id: string): LessonUpdate =>
  (lp) => {
    const a = lp.quiz?.[id];
    if (!a || a.tries === 0 || quizSettled(lp, id)) return lp;
    return doneIfSettled(
      lesson,
      id,
      updateQuiz(lp, id, (x) => ({ ...x, revealed: true })),
    );
  };

export const setGuess =
  (id: string, guess: string): LessonUpdate =>
  (lp) =>
    lp.predictions[id]?.locked
      ? lp
      : { ...lp, predictions: { ...lp.predictions, [id]: { guess, locked: false } } };

/** Lock in every prediction that has a guess that parses. Done when all are locked. */
export const lockPredictions =
  (lesson: Lesson): LessonUpdate =>
  (lp) => {
    const predictions = { ...lp.predictions };
    for (const p of lesson.predictions) {
      const a = predictions[p.id];
      if (a && !a.locked && parseGuess(a.guess) !== null)
        predictions[p.id] = { ...a, locked: true };
    }
    const next = { ...lp, predictions };
    return canComplete(lesson, next, 'predict') && lessonSteps(lesson).includes('predict')
      ? { ...next, done: withDone(lesson, next.done, 'predict') }
      : next;
  };

/** Record a check run of an exercise. A pass marks the step done. */
export const recordCheckRun =
  (
    lesson: Lesson,
    step: ExerciseStep,
    run: { passed: boolean; results: CheckResult[]; diagnostics: string[] },
  ): LessonUpdate =>
  (lp) => {
    const next = updateExercise(lp, step, (e) => ({
      ...e,
      attempts: e.attempts + 1,
      passed: e.passed || run.passed,
      results: run.results,
      diagnostics: run.diagnostics,
    }));
    return run.passed ? { ...next, done: withDone(lesson, next.done, step) } : next;
  };

export const revealHint =
  (step: ExerciseStep, index: number): LessonUpdate =>
  (lp) =>
    updateExercise(lp, step, (e) =>
      e.hints.includes(index) ? e : { ...e, hints: [...e.hints, index] },
    );

export const seeSolution =
  (step: ExerciseStep): LessonUpdate =>
  (lp) =>
    updateExercise(lp, step, (e) => (solutionUnlocked(e) ? { ...e, solutionSeen: true } : e));

export const setNotes =
  (notes: string): LessonUpdate =>
  (lp) => ({ ...lp, notes });

// ---- loading, export and import -----------------------------------------------------------

export class ProgressError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isStep = (v: unknown): v is Step => (STEPS as readonly unknown[]).includes(v);
const isExStep = (v: unknown): v is ExerciseStep =>
  (EXERCISE_STEPS as readonly unknown[]).includes(v);
const nat = (v: unknown): number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0;

function cleanResults(v: unknown): CheckResult[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const ok = v.every(
    (r) =>
      isObj(r) &&
      typeof r.id === 'string' &&
      typeof r.title === 'string' &&
      typeof r.kind === 'string' &&
      ['pass', 'fail', 'skipped'].includes(r.status as string) &&
      typeof r.expected === 'string' &&
      typeof r.detail === 'string',
  );
  return ok ? (v as CheckResult[]) : undefined;
}

function cleanExercise(v: unknown): ExerciseProgress {
  const e = emptyExerciseProgress();
  if (!isObj(v)) return e;
  e.attempts = nat(v.attempts);
  e.passed = v.passed === true;
  e.solutionSeen = v.solutionSeen === true;
  if (Array.isArray(v.hints)) e.hints = [...new Set(v.hints.filter((h) => nat(h) === h))];
  const results = cleanResults(v.results);
  if (results) e.results = results;
  if (Array.isArray(v.diagnostics)) {
    e.diagnostics = v.diagnostics.filter((d): d is string => typeof d === 'string');
  }
  return e;
}

function cleanLesson(v: unknown): LessonProgress {
  const lp = emptyLessonProgress();
  if (!isObj(v)) return lp;
  if (isStep(v.step)) lp.step = v.step;
  if (Array.isArray(v.done)) lp.done = STEPS.filter((s) => (v.done as unknown[]).includes(s));
  if (isObj(v.code)) {
    for (const [k, c] of Object.entries(v.code))
      if (isExStep(k) && typeof c === 'string') lp.code[k] = c;
  }
  if (isObj(v.predictions)) {
    for (const [id, a] of Object.entries(v.predictions)) {
      if (isObj(a) && typeof a.guess === 'string') {
        lp.predictions[id] = { guess: a.guess, locked: a.locked === true };
      }
    }
  }
  if (isObj(v.exercises)) {
    for (const [k, e] of Object.entries(v.exercises))
      if (isExStep(k)) lp.exercises[k] = cleanExercise(e);
  }
  if (isObj(v.quiz)) {
    const quiz: Record<string, QuizAnswer> = {};
    for (const [id, a] of Object.entries(v.quiz)) {
      if (isObj(a) && typeof a.answer === 'string') {
        quiz[id] = {
          answer: a.answer,
          tries: nat(a.tries),
          right: a.right === true,
          revealed: a.revealed === true,
        };
      }
    }
    lp.quiz = quiz;
  }
  if (isObj(v.files)) {
    const files: Partial<Record<ExerciseStep, Record<string, string>>> = {};
    for (const [k, set] of Object.entries(v.files)) {
      if (!isExStep(k) || !isObj(set)) continue;
      const clean: Record<string, string> = {};
      for (const [name, text] of Object.entries(set))
        if (typeof text === 'string') clean[name] = text;
      files[k] = clean;
    }
    if (Object.keys(files).length) lp.files = files;
  }
  if (isObj(v.milestones)) {
    // T-073: a project's milestones
    const milestones: Record<string, ExerciseProgress> = {};
    for (const [id, e] of Object.entries(v.milestones)) milestones[id] = cleanExercise(e);
    lp.milestones = milestones;
  }
  if (typeof v.scratch === 'string') lp.scratch = v.scratch;
  if (typeof v.notes === 'string') lp.notes = v.notes;
  lp.updated = nat(v.updated);
  return lp;
}

/** Bring older stored versions up to PROGRESS_VERSION. Version 1 is the first. */
function migrate(data: Record<string, unknown>): Record<string, unknown> {
  return data;
}

/**
 * Read progress from parsed JSON (local storage or an exported file). Throws ProgressError if it
 * is not progress data or was written by a newer version of the app. Unknown fields and
 * malformed entries are dropped, so a damaged lesson entry does not lose the others.
 */
export function parseProgress(data: unknown): Progress {
  if (!isObj(data)) throw new ProgressError('this is not a progress file (expected a JSON object)');
  if ('format' in data && data.format !== PROGRESS_FORMAT) {
    throw new ProgressError(`this is not a progress file (format "${String(data.format)}")`);
  }
  const version = data.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new ProgressError('this is not a progress file (no version number)');
  }
  if (version > PROGRESS_VERSION) {
    throw new ProgressError(
      `this progress was saved by a newer version of the app (format ${version}; this app reads up to ${PROGRESS_VERSION})`,
    );
  }
  const d = migrate(data);
  const p = emptyProgress();
  if (typeof d.current === 'string') p.current = d.current;
  if (isObj(d.lessons)) {
    for (const [id, lp] of Object.entries(d.lessons)) p.lessons[id] = cleanLesson(lp);
  }
  const review = cleanReview(d.review);
  if (review) p.review = review;
  const sprites = cleanSprites(d.sprites);
  if (sprites) p.sprites = sprites;
  const charsets = cleanCharsets(d.charsets);
  if (charsets) p.charsets = charsets;
  return p;
}

/** The text of an export file. */
export function exportProgress(p: Progress, now = new Date()): string {
  return JSON.stringify({ format: PROGRESS_FORMAT, exported: now.toISOString(), ...p }, null, 2);
}

/** Parse the text of an export file. Throws ProgressError with a message for the learner. */
export function importProgress(text: string): Progress {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ProgressError('this file is not JSON');
  }
  return parseProgress(data);
}

/** File name for an export, e.g. c64-workshop-progress-2026-12-12.json. */
export function exportFileName(now = new Date()): string {
  return `c64-workshop-progress-${now.toISOString().slice(0, 10)}.json`;
}

// ---- sprite drawings (T-074) ---------------------------------------------------------------

/** One drawing of the sprite editor (src/ui/tools/sprites/). */
export interface SpriteDrawing {
  /** The learner's name for it; the label of the generated source. */
  name: string;
  multicolour: boolean;
  /** The 63 bytes as 126 hex digits. */
  bytes: string;
  /** Colours to preview it in: background, $D025, the sprite's own ($D027+n), $D026. */
  colours: [number, number, number, number];
}

export const MAX_SPRITE_DRAWINGS = 64;

/** Replace the drawings. */
export function setSpriteDrawings(p: Progress, sprites: readonly SpriteDrawing[]): Progress {
  return { ...p, sprites: sprites.slice(0, MAX_SPRITE_DRAWINGS) };
}

function cleanSprites(v: unknown): SpriteDrawing[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: SpriteDrawing[] = [];
  for (const s of v.slice(0, MAX_SPRITE_DRAWINGS)) {
    if (!isObj(s) || typeof s.bytes !== 'string' || !/^[0-9a-f]{126}$/i.test(s.bytes)) continue;
    const c = Array.isArray(s.colours) ? s.colours : [];
    const colour = (i: number, d: number) =>
      typeof c[i] === 'number' && Number.isInteger(c[i]) ? (c[i] as number) & 15 : d;
    out.push({
      name: typeof s.name === 'string' ? s.name.slice(0, 40) : 'sprite',
      multicolour: s.multicolour === true,
      bytes: s.bytes.toLowerCase(),
      colours: [colour(0, 6), colour(1, 2), colour(2, 1), colour(3, 7)],
    });
  }
  return out;
}

// ---- character sets (T-075) -----------------------------------------------------------------

/** One edited character of a set. */
export interface CharsetChar {
  /** The screen code, 0-255; unique in its set. */
  code: number;
  multicolour: boolean;
  /** The 8 bytes as 16 hex digits. */
  bytes: string;
}

/** One set of the character-set editor (src/ui/tools/charset/). */
export interface CharsetDrawing {
  /** The learner's name for it; the start of each character's label in the generated source. */
  name: string;
  /** Colours to preview it in: $D021, $D022, $D023, the cell's colour RAM. */
  colours: [number, number, number, number];
  /** The edited characters, by screen code. */
  chars: CharsetChar[];
}

export const MAX_CHARSETS = 16;

/** Replace the sets. */
export function setCharsets(p: Progress, charsets: readonly CharsetDrawing[]): Progress {
  return { ...p, charsets: charsets.slice(0, MAX_CHARSETS) };
}

function cleanCharsets(v: unknown): CharsetDrawing[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: CharsetDrawing[] = [];
  for (const s of v.slice(0, MAX_CHARSETS)) {
    if (!isObj(s)) continue;
    const c = Array.isArray(s.colours) ? s.colours : [];
    const colour = (i: number, d: number) =>
      typeof c[i] === 'number' && Number.isInteger(c[i]) ? (c[i] as number) & 15 : d;
    const chars = new Map<number, CharsetChar>();
    for (const ch of Array.isArray(s.chars) ? s.chars : []) {
      if (!isObj(ch) || typeof ch.bytes !== 'string' || !/^[0-9a-f]{16}$/i.test(ch.bytes)) continue;
      const code = ch.code;
      if (typeof code !== 'number' || !Number.isInteger(code) || code < 0 || code > 255) continue;
      chars.set(code, {
        code,
        multicolour: ch.multicolour === true,
        bytes: ch.bytes.toLowerCase(),
      });
    }
    out.push({
      name: typeof s.name === 'string' ? s.name.slice(0, 40) : 'chars',
      colours: [colour(0, 6), colour(1, 2), colour(2, 11), colour(3, 1)],
      chars: [...chars.values()].sort((a, b) => a.code - b.code),
    });
  }
  return out;
}
