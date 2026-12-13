// Running a lesson's exercises and predictions, and choosing hints.
import type { AssembleResult, Diagnostic } from '../assembler';
import {
  FLAG_BITS,
  STUB_FILE,
  assembleProgram,
  hex2,
  hex4,
  runChecks,
  type CheckReport,
  type CheckResult,
  type ProgramRunner,
} from '../checks';
import { editableFiles, programFiles, solutionOthers, solutionProgramFiles } from './files';
import type { Exercise, ExerciseStep, Hint, Lesson, Measure, Prediction } from './lesson';

function exercise(lesson: Lesson, step: ExerciseStep): Exercise {
  const e = lesson.exercises[step];
  if (!e) throw new Error(`lesson ${lesson.id} has no ${step} exercise`);
  return e;
}

/**
 * The assembler's input for the learner's code: `code` is the entry file's text (the exercise's
 * other starter files unchanged) or all the learner's editable files (ADR-0019). The lesson's other
 * `.asm` files stay available to `.include`. Without `code`, the starter files.
 */
export function learnerProgramFiles(
  lesson: Lesson,
  e: Exercise,
  code?: string | Record<string, string>,
): Record<string, string> {
  if (code === undefined) code = lesson.files[e.starter] ?? '';
  return programFiles(lesson, e, editableFiles(lesson, e, code));
}

/** Check the learner's code for an exercise (`code` as in `learnerProgramFiles`). */
export function checkExercise(
  runner: ProgramRunner,
  lesson: Lesson,
  step: ExerciseStep,
  code?: string | Record<string, string>,
): CheckReport {
  const e = exercise(lesson, step);
  const editable = editableFiles(lesson, e, code ?? lesson.files[e.starter] ?? '');
  return runChecks(
    runner,
    programFiles(lesson, e, editable),
    e.starter,
    e.checks,
    e.run,
    e.runs,
    Object.keys(editable),
  );
}

/** Check the exercise's reference solution, as the content tests do. */
export function checkSolution(
  runner: ProgramRunner,
  lesson: Lesson,
  step: ExerciseStep,
): CheckReport {
  const e = exercise(lesson, step);
  const learner = [e.solution, ...Object.keys(solutionOthers(lesson, e))];
  return runChecks(
    runner,
    solutionProgramFiles(lesson, e),
    e.solution,
    e.checks,
    e.run,
    e.runs,
    learner,
  );
}

/** Address of the instruction a measure counts, or an explanation why there is none. */
function countedAddress(program: AssembleResult, main: string, m: Measure): number | string | null {
  if (m.kind !== 'executions') return null;
  if ('label' in m) {
    const a = program.labels[m.label];
    return a === undefined ? `the program has no label "${m.label}"` : a;
  }
  const line = program.listing.find((l) => l.file === main && l.line === m.line);
  if (!line?.mnemonic || line.address === null) return `${main} line ${m.line} has no instruction`;
  return line.address;
}

export interface Measured {
  id: string;
  /** The machine's value, or null if it could not be measured (see `problem`). */
  actual: number | null;
  problem?: string;
}

/**
 * Measure every prediction's value by running the Run exercise's program: `code` if given (the
 * learner's version), else the lesson's starter.
 */
export function measurePredictions(
  runner: ProgramRunner,
  lesson: Lesson,
  code?: string | Record<string, string>,
): Measured[] {
  if (lesson.predictions.length === 0) return [];
  const e = exercise(lesson, 'run');
  const files = learnerProgramFiles(lesson, e, code);
  const program = assembleProgram(files, e.starter, e.run.entry);
  if (!program.ok || !program.prg) {
    return lesson.predictions.map((p) => ({
      id: p.id,
      actual: null,
      problem: 'the program does not assemble',
    }));
  }
  const counted = new Map<string, number>();
  const problems = new Map<string, string>();
  for (const p of lesson.predictions) {
    const a = countedAddress(program, e.starter, p.measure);
    if (typeof a === 'number') counted.set(p.id, a);
    else if (typeof a === 'string') problems.set(p.id, a);
  }
  const run = runner.run(program.prg, e.run, { count: [...new Set(counted.values())] });
  return lesson.predictions.map((p): Measured => {
    const problem = problems.get(p.id);
    if (problem) return { id: p.id, actual: null, problem };
    if (!run.start) return { id: p.id, actual: null, problem: 'the program did not start' };
    const m = p.measure;
    switch (m.kind) {
      case 'register':
        return { id: p.id, actual: run.end.cpu[m.register] };
      case 'flag':
        return { id: p.id, actual: (run.end.cpu.flags >> FLAG_BITS[m.flag]) & 1 };
      case 'memory':
        return { id: p.id, actual: run.end.memory[m.address]! };
      case 'executions':
        return { id: p.id, actual: run.executions.get(counted.get(p.id)!) ?? 0 };
      case 'sid': {
        const sid = run.end.sid;
        if (!sid) return { id: p.id, actual: null, problem: 'the SID was not recorded' };
        return {
          id: p.id,
          actual: 'register' in m ? sid.regs[m.register - 0xd400]! : sid.envelope[m.envelope - 1]!,
        };
      }
    }
  });
}

/** A value the way the prediction's answer was written: `$28` or `40`. */
export function formatAnswer(p: Prediction, value: number): string {
  if (p.format === 'decimal') return String(value);
  return value > 0xff ? hex4(value) : hex2(value);
}

/**
 * The hints to offer, in reveal order: hints keyed to a failing check or to a diagnostic the
 * assembler reported come first (in lesson order), then the general hints. Hints keyed to a
 * passing check, or to a diagnostic that is not present, are left out.
 */
export function hintsFor(
  e: Exercise,
  results: readonly CheckResult[] = [],
  diagnostics: readonly Diagnostic[] = [],
): Hint[] {
  const failing = new Set(results.filter((r) => r.status === 'fail').map((r) => r.id));
  const codes = new Set(diagnostics.filter((d) => d.file !== STUB_FILE).map((d) => d.code));
  const keyed = e.hints.filter(
    (h) =>
      (h.check !== undefined && failing.has(h.check)) ||
      (h.diagnostic !== undefined && codes.has(h.diagnostic)),
  );
  const general = e.hints.filter((h) => h.check === undefined && h.diagnostic === undefined);
  return [...keyed, ...general];
}
