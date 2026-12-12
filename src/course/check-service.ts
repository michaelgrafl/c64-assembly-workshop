// Checking the learner's code for one exercise, as a request/response service. In the browser it
// runs in a web worker of its own with its own Machine (ADR-0012), so a check run never touches
// the C64 the learner is watching. Pure TS: the same code runs under Node in tests.
import type { Diagnostic } from '../assembler';
import {
  STUB_FILE,
  assembleProgram,
  type CheckResult,
  type Outcome,
  type ProgramRunner,
  type State,
} from '../checks';
import { checkExercise, learnerProgramFiles, measurePredictions, type Measured } from './exercise';
import type { ExerciseStep, Lesson } from './lesson';
import { checkMilestone } from './project';

export interface CheckRequest {
  lesson: string;
  step: ExerciseStep;
  /**
   * The learner's version of the exercise's starter file, or all their editable files with the
   * entry under the starter's name (T-071, ADR-0019).
   */
  code: string | Record<string, string>;
  /** Also measure the lesson's predictions on this code (the Run exercise). */
  measure: boolean;
  /** T-073: in a project (step `make`), run this milestone's tests. */
  milestone?: string;
}

/** A CheckReport cut down to what the UI needs, cheap to send between threads. */
export interface CheckResponse {
  lesson: string;
  step: ExerciseStep;
  /** T-073: the milestone whose tests ran, in a project. */
  milestone?: string;
  passed: boolean;
  results: CheckResult[];
  /** The learner's diagnostics (none from the generated BASIC stub). */
  diagnostics: Diagnostic[];
  /** The program the checks ran, byte for byte; the visible run must launch the same bytes. */
  prg: Uint8Array | null;
  outcome: Outcome | null;
  cycles: number | null;
  /** Prediction measurements, if asked for. */
  measured: Measured[] | null;
  /** Time spent in the check service, assembling included. */
  ms: number;
  /**
   * The machine when the check run ended (64 KB CPU view and registers) and memory when the
   * program started, for "Copy for AI chat". Null when the program did not run.
   */
  end: (State & { start: Uint8Array | null }) | null;
}

export function runCheckRequest(
  runner: ProgramRunner,
  lessons: readonly Lesson[],
  req: CheckRequest,
  now: () => number = () => performance.now(),
): CheckResponse {
  const t0 = now();
  const lesson = lessons.find((l) => l.id === req.lesson);
  if (!lesson) throw new Error(`no lesson ${req.lesson}`);
  const report =
    req.milestone !== undefined
      ? checkMilestone(runner, lesson, req.milestone, req.code)
      : checkExercise(runner, lesson, req.step, req.code);
  const measured = req.measure ? measurePredictions(runner, lesson, req.code) : null;
  return {
    lesson: req.lesson,
    step: req.step,
    ...(req.milestone !== undefined ? { milestone: req.milestone } : {}),
    passed: report.passed,
    results: report.results,
    diagnostics: report.program.diagnostics.filter((d) => d.file !== STUB_FILE),
    prg: report.program.prg,
    outcome: report.run?.outcome ?? null,
    cycles: report.run?.cycles ?? null,
    measured,
    ms: now() - t0,
    end: report.run ? { ...report.run.end, start: report.run.start } : null,
  };
}

/**
 * Assemble the learner's code for an exercise exactly as `checkExercise` does (the lesson's files
 * with the learner's on top, behind the BASIC stub), for the run on the visible machine.
 */
export function assembleExercise(
  lesson: Lesson,
  step: ExerciseStep,
  code: string | Record<string, string>,
) {
  const e = lesson.exercises[step];
  if (!e) throw new Error(`lesson ${lesson.id} has no ${step} exercise`);
  return assembleProgram(learnerProgramFiles(lesson, e, code), e.starter, e.run.entry);
}

/** Where the scratchpad's program starts (behind its `10 SYS 2064` stub). */
export const SCRATCH_ENTRY = 0x0810;

/**
 * Assemble the scratchpad of a lesson with nothing to run, like an exercise (behind the BASIC
 * stub, started at $0810), so "Assemble & run" works the same way. Nothing checks it.
 */
export function assembleScratch(code: string, file: string) {
  return assembleProgram({ [file]: code }, file, SCRATCH_ENTRY);
}
