// T-073 (ADR-0021): project lessons. Running a milestone's tests on the learner's files or on a
// reference solution, which milestone comes next, the learner's progress through the milestones,
// and the content harness rules for projects. Pure TS.
import { runChecks, type CheckReport, type CheckResult, type ProgramRunner } from '../checks';
import { editableFiles, libraryFiles, programFiles } from './files';
import type { Exercise, Lesson, Milestone } from './lesson';
import {
  emptyExerciseProgress,
  solutionUnlocked,
  type ExerciseProgress,
  type LessonProgress,
  type LessonUpdate,
} from './progress';

/** The exercise that carries a project's file set (starter, files, library). */
export function projectFiles(lesson: Lesson): Exercise {
  const e = lesson.exercises.make;
  if (!lesson.project || !e) throw new Error(`lesson ${lesson.id} is not a project`);
  return e;
}

export function findMilestone(lesson: Lesson, id: string): Milestone {
  const m = lesson.project?.milestones.find((x) => x.id === id);
  if (!m) throw new Error(`lesson ${lesson.id} has no milestone ${id}`);
  return m;
}

/**
 * Run a milestone's tests on the learner's files (`code` as for `checkExercise`: the entry file's
 * text or every editable file; without it, the starter files).
 */
export function checkMilestone(
  runner: ProgramRunner,
  lesson: Lesson,
  id: string,
  code?: string | Record<string, string>,
): CheckReport {
  const make = projectFiles(lesson);
  const e = findMilestone(lesson, id).exercise;
  const editable = editableFiles(lesson, make, code ?? lesson.files[make.starter] ?? '');
  return runChecks(
    runner,
    programFiles(lesson, make, editable),
    make.starter,
    e.checks,
    e.run,
    e.runs,
    Object.keys(editable),
  );
}

/** A milestone's reference program, by the learner's file names, entry first (no library files). */
export function milestoneSolutionFiles(lesson: Lesson, m: Milestone): Record<string, string> {
  return Object.fromEntries(
    Object.entries(m.solution).map(([name, key]) => [name, lesson.files[key] ?? '']),
  );
}

/** Run the tests of milestone `tests` on the reference solution of milestone `solution`. */
export function checkMilestoneSolution(
  runner: ProgramRunner,
  lesson: Lesson,
  solution: Milestone,
  tests: Milestone,
): CheckReport {
  const make = projectFiles(lesson);
  const own = milestoneSolutionFiles(lesson, solution);
  const e = tests.exercise;
  return runChecks(
    runner,
    { ...own, ...libraryFiles(lesson, make) },
    make.starter,
    e.checks,
    e.run,
    e.runs,
    Object.keys(own),
  );
}

const failing = (results: readonly CheckResult[]) =>
  results
    .filter((r) => r.status !== 'pass')
    .map((r) => `${r.run ? `${r.run}: ` : ''}${r.title}: ${r.detail}`)
    .join('; ');

/**
 * The content harness rules for a project (ADR-0021), as a list of problems (empty: all good):
 * every milestone's reference solution assembles without errors or warnings and passes its own and
 * every earlier milestone's tests; the previous milestone's solution (for the first, the starter
 * files) fails at least one of the milestone's tests.
 */
export function projectHarness(runner: ProgramRunner, lesson: Lesson): string[] {
  const problems: string[] = [];
  const ms = lesson.project?.milestones ?? [];
  const name = (i: number) => `milestone ${i + 1} (${ms[i]!.id})`;
  ms.forEach((m, i) => {
    for (let j = 0; j <= i; j++) {
      const report = checkMilestoneSolution(runner, lesson, m, ms[j]!);
      if (j === i && report.program.diagnostics.length) {
        const d = report.program.diagnostics[0]!;
        problems.push(
          `the reference solution of ${name(i)} does not assemble cleanly: ${m.id}/${d.file} line ${d.line}: ${d.severity}: ${d.message}`,
        );
      }
      if (!report.passed) {
        problems.push(
          `the reference solution of ${name(i)} fails the tests of ${name(j)}: ${failing(report.results)}`,
        );
      }
    }
    const before =
      i === 0
        ? checkMilestone(runner, lesson, m.id)
        : checkMilestoneSolution(runner, lesson, ms[i - 1]!, m);
    if (!before.results.some((r) => r.status === 'fail')) {
      problems.push(
        i === 0
          ? `the starter files already pass every test of ${name(i)}`
          : `the reference solution of ${name(i - 1)} already passes every test of ${name(i)}`,
      );
    }
  });
  return problems;
}

// ---- progress --------------------------------------------------------------------------------

export function milestoneProgress(lp: LessonProgress, id: string): ExerciseProgress {
  return lp.milestones?.[id] ?? emptyExerciseProgress();
}

/** Index of the current milestone: the first not passed; the number of milestones when all are. */
export function currentMilestone(lesson: Lesson, lp: LessonProgress): number {
  const ms = lesson.project?.milestones ?? [];
  const i = ms.findIndex((m) => !milestoneProgress(lp, m.id).passed);
  return i < 0 ? ms.length : i;
}

/** Every milestone has passed (at some time). */
export function projectComplete(lesson: Lesson, lp: LessonProgress): boolean {
  const ms = lesson.project?.milestones ?? [];
  return ms.length > 0 && currentMilestone(lesson, lp) === ms.length;
}

/**
 * Which milestone's tests run next in one "Assemble & run" (ADR-0021), given the milestone that
 * was current when it started and the milestones tested so far (id → passed): the current one,
 * then the following ones while they pass, then the earlier ones so a regression shows. Null when
 * done.
 */
export function nextMilestoneToTest(
  lesson: Lesson,
  current: number,
  tested: ReadonlyMap<string, boolean>,
): number | null {
  const ms = lesson.project?.milestones ?? [];
  for (let k = current; k < ms.length; k++) {
    const passed = tested.get(ms[k]!.id);
    if (passed === undefined) return k;
    if (!passed) break;
  }
  for (let j = 0; j < Math.min(current, ms.length); j++) {
    if (!tested.has(ms[j]!.id)) return j;
  }
  return null;
}

function updateMilestone(
  lp: LessonProgress,
  id: string,
  f: (e: ExerciseProgress) => ExerciseProgress,
): LessonProgress {
  return { ...lp, milestones: { ...lp.milestones, [id]: f(milestoneProgress(lp, id)) } };
}

/**
 * Record a test run of milestone `id`. `attempt`: it is the first test run of an "Assemble & run",
 * which counts as one attempt of the project. When every milestone has passed, the project's
 * Make exercise passes and the lesson is complete.
 */
export const recordMilestoneRun =
  (
    lesson: Lesson,
    id: string,
    run: { passed: boolean; results: CheckResult[]; diagnostics: string[] },
    attempt: boolean,
  ): LessonUpdate =>
  (lp) => {
    let next = updateMilestone(lp, id, (e) => ({
      ...e,
      attempts: e.attempts + 1,
      passed: e.passed || run.passed,
      results: run.results,
      diagnostics: run.diagnostics,
    }));
    const make = next.exercises.make ?? emptyExerciseProgress();
    const complete = projectComplete(lesson, next);
    next = {
      ...next,
      exercises: {
        ...next.exercises,
        make: {
          ...make,
          attempts: make.attempts + (attempt ? 1 : 0),
          passed: make.passed || complete,
        },
      },
    };
    if (complete && !next.done.includes('make')) next = { ...next, done: [...next.done, 'make'] };
    return next;
  };

export const revealMilestoneHint =
  (id: string, index: number): LessonUpdate =>
  (lp) =>
    updateMilestone(lp, id, (e) =>
      e.hints.includes(index) ? e : { ...e, hints: [...e.hints, index] },
    );

export const seeMilestoneSolution =
  (id: string): LessonUpdate =>
  (lp) =>
    updateMilestone(lp, id, (e) => (solutionUnlocked(e) ? { ...e, solutionSeen: true } : e));
