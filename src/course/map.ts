// What the course map shows, computed from the lessons and stored progress (T-009). Pure TS.
//
// Coverage rule (instructions and memory landmarks): "not yet" until the lesson that introduces it
// is complete; then "introduced"; "fluent" once every review question of that lesson has reached
// box FLUENT_BOX (two right answers in a row in review, with no wrong answer since).
import type { Mnemonic } from '../assembler';
import { EXERCISE_STEPS, STEP_TITLES, type ExerciseStep, type Lesson } from './lesson';
import { LANDMARKS, MODULES, type CourseModule, type Landmark } from './modules';
import { continueLesson, lessonComplete, type Progress } from './progress';
import { FLUENT_BOX, cardKey } from './review';
import type { Question } from './questions';

export type ModuleStatus = 'done' | 'current' | 'started' | 'ahead' | 'unwritten';

export interface ModuleView {
  module: CourseModule;
  lessons: Lesson[];
  complete: number;
  status: ModuleStatus;
}

/** Every planned module with its written lessons and how far the learner is. */
export function moduleViews(lessons: readonly Lesson[], p: Progress): ModuleView[] {
  const next = continueLesson(lessons, p);
  // T-084: a lesson a module lists by id (the Pong milestone's project) is that module's, not its number's.
  const listed = new Set(MODULES.flatMap((m) => m.lessons ?? []));
  return MODULES.map((module) => {
    const own = lessons.filter((l) =>
      module.lessons
        ? module.lessons.includes(l.id)
        : module.number !== null && l.module === module.number && !listed.has(l.id),
    );
    const complete = own.filter((l) => lessonComplete(l, p.lessons[l.id])).length;
    const status: ModuleStatus =
      own.length === 0
        ? 'unwritten'
        : complete === own.length
          ? 'done'
          : next && own.includes(next)
            ? 'current'
            : complete > 0 || own.some((l) => p.lessons[l.id])
              ? 'started'
              : 'ahead';
    return { module, lessons: own, complete, status };
  });
}

export type Coverage = 'fluent' | 'introduced' | 'not-yet';

function lessonCoverage(lesson: Lesson, p: Progress): Coverage {
  if (!lessonComplete(lesson, p.lessons[lesson.id])) return 'not-yet';
  const cards = p.review?.cards ?? {};
  const fluent =
    lesson.review.length > 0 &&
    lesson.review.every((q) => (cards[cardKey(lesson, q)]?.box ?? 0) >= FLUENT_BOX);
  return fluent ? 'fluent' : 'introduced';
}

export interface CoverageItem<T> {
  item: T;
  /** The lesson that introduces it, if one is written. */
  lesson: Lesson | null;
  coverage: Coverage;
}

/** Every official instruction, alphabetically, with its coverage. */
export function instructionCoverage(
  lessons: readonly Lesson[],
  p: Progress,
  mnemonics: readonly string[],
): CoverageItem<Mnemonic>[] {
  return [...mnemonics].sort().map((m) => {
    const lesson = lessons.find((l) => l.introduces.instructions.includes(m as Mnemonic)) ?? null;
    return {
      item: m as Mnemonic,
      lesson,
      coverage: lesson ? lessonCoverage(lesson, p) : 'not-yet',
    };
  });
}

/** Every landmark in LANDMARKS order, with its coverage. */
export function landmarkCoverage(
  lessons: readonly Lesson[],
  p: Progress,
): CoverageItem<Landmark>[] {
  return LANDMARKS.map((item) => {
    const lesson = lessons.find((l) => l.introduces.addresses.includes(item.address)) ?? null;
    return { item, lesson, coverage: lesson ? lessonCoverage(lesson, p) : 'not-yet' };
  });
}

export interface SlowExercise {
  lesson: Lesson;
  step: ExerciseStep;
  attempts: number;
  passed: boolean;
}
export interface MissedQuestion {
  lesson: Lesson;
  question: Question;
  wrong: number;
  right: number;
}

/** Exercises with at least this many check runs count as slow. */
export const SLOW_ATTEMPTS = 3;

/**
 * Facts for "Where you slow down", from stored progress only: the exercises that took the most
 * check runs (at least SLOW_ATTEMPTS), and the review questions answered wrong most often. At most
 * `limit` of each, most first, ties in course order.
 */
export function slowSpots(
  lessons: readonly Lesson[],
  p: Progress,
  limit = 3,
): { exercises: SlowExercise[]; questions: MissedQuestion[] } {
  const exercises: SlowExercise[] = [];
  const questions: MissedQuestion[] = [];
  for (const lesson of lessons) {
    const lp = p.lessons[lesson.id];
    for (const step of EXERCISE_STEPS) {
      const e = lesson.exercises[step] && lp?.exercises[step];
      if (e && e.attempts >= SLOW_ATTEMPTS) {
        exercises.push({ lesson, step, attempts: e.attempts, passed: e.passed });
      }
    }
    for (const question of lesson.review) {
      const c = p.review?.cards[cardKey(lesson, question)];
      if (c && c.wrong > 0) questions.push({ lesson, question, wrong: c.wrong, right: c.right });
    }
  }
  // Array.prototype.sort is stable, so ties keep course order.
  return {
    exercises: exercises.sort((a, b) => b.attempts - a.attempts).slice(0, limit),
    questions: questions.sort((a, b) => b.wrong - a.wrong).slice(0, limit),
  };
}

/** "2.4 Make"; a project (T-073): "6.9 Pong" */
export const exerciseName = (lesson: Lesson, step: ExerciseStep): string =>
  lesson.project ? `${lesson.id} ${lesson.title}` : `${lesson.id} ${STEP_TITLES[step]}`;
