// The lesson model. The file format is documented in docs/lesson-format.md.
import type { DiagnosticCode, Mnemonic } from '../assembler';
import type { CheckSpec, Flag, Register, RunOptions, ScriptedRun } from '../checks';
import type { KeyMode } from './keys';
import type { Question } from './questions';

/** The lesson loop, in order (docs/design.md, "Teaching method"). */
export const STEPS = ['recall', 'learn', 'predict', 'run', 'modify', 'make'] as const;
export type Step = (typeof STEPS)[number];
export const STEP_TITLES: Record<Step, string> = {
  recall: 'Recall',
  learn: 'Learn',
  predict: 'Predict',
  run: 'Run',
  modify: 'Modify',
  make: 'Make',
};

/** Steps that have code to run and checks to pass. */
export const EXERCISE_STEPS = ['run', 'modify', 'make'] as const;
export type ExerciseStep = (typeof EXERCISE_STEPS)[number];

export interface Hint {
  /** Markdown. */
  text: string;
  /** Show this hint only while this check (an id in the same exercise) fails. */
  check?: string;
  /** Show this hint only while the assembler reports this diagnostic code. */
  diagnostic?: DiagnosticCode;
}

export interface Exercise {
  step: ExerciseStep;
  /** File the learner starts from and edits (a key of `Lesson.files`). */
  starter: string;
  /** Reference solution (a key of `Lesson.files`). For `run` it is the starter itself. */
  solution: string;
  /**
   * T-071: more files the learner starts from and edits, in tab order after the starter (keys of
   * `Lesson.files`). The starter stays the entry file. Absent when the exercise has one file.
   */
  files?: string[];
  /** T-071: provided files the learner can read and `.include` but not change (read-only tabs). */
  library?: string[];
  /**
   * T-071: the reference version of the learner's other files, by the learner's file name: a key
   * of `files`, or a file the solution adds. The value is a key of `Lesson.files`. Files of
   * `files` not listed here are the same in the solution as in the starter.
   */
  solutionFiles?: Record<string, string>;
  /** In order; the first is always an `assembles` check. */
  checks: CheckSpec[];
  /** In the order they are revealed. */
  hints: Hint[];
  run: RunOptions;
  /**
   * T-070: runs with scripted input (joystick, keys), each with its own checks. Absent when the
   * exercise has none.
   */
  runs?: ScriptedRun[];
  /** T-066: what the C64 pane's keys do when the exercise opens. Absent: the C64 keyboard. */
  keys?: KeyMode;
}

/** A machine value a prediction is compared with, measured by running the Run exercise's starter. */
export type Measure =
  | { kind: 'register'; register: Register }
  | { kind: 'flag'; flag: Flag }
  | { kind: 'memory'; address: number }
  | { kind: 'executions'; label: string }
  | { kind: 'executions'; line: number }
  /** T-087: the value last stored to a SID register ($D400-$D418), which memory does not show. */
  | { kind: 'sid'; register: number }
  /** T-087: the envelope level (0-255) of voice 1, 2 or 3. */
  | { kind: 'sid'; envelope: number };

export interface Prediction {
  id: string;
  /** Markdown. */
  question: string;
  /** The right answer. The content tests check it against the machine. */
  answer: number;
  /** How the lesson wrote the answer ("$28" → hex, 40 → decimal); show values the same way. */
  format: 'hex' | 'decimal';
  measure: Measure;
  /** Markdown shown after the learner compares their guess with the machine. */
  explain?: string;
}

/** Instructions and addresses a lesson introduces (front matter `introduces`). */
export interface Introduces {
  /** Lower case, in the order the lesson lists them. */
  instructions: Mnemonic[];
  /** Addresses of memory landmarks (see `LANDMARKS` in modules.ts). */
  addresses: number[];
}

export interface Lesson {
  /** "2.3": module 2, lesson 3. From the lesson's directory name. */
  id: string;
  module: number;
  number: number;
  /** URL-friendly id from the directory name, e.g. "2.3-indexing-with-x". */
  slug: string;
  title: string;
  /** Directory of the lesson, relative to the repository root, e.g. "content/module-2/2.3-indexing-with-x". */
  dir: string;
  /** Markdown of each step present, in lesson-loop order. */
  sections: { step: Step; markdown: string }[];
  /** Empty only in a lesson without a program to run, which then has a quiz. */
  exercises: Partial<Record<ExerciseStep, Exercise>>;
  predictions: Prediction[];
  /**
   * Questions answered without running anything, shown at the end of a step's text (e.g. recall
   * questions in Recall, conversion practice in Learn). Empty when the lesson has none.
   */
  quiz: Partial<Record<Step, Question[]>>;
  /** The lesson's review bank: questions for spaced recall (T-009). Empty when there are none. */
  review: Question[];
  /**
   * What the lesson teaches first, for the course map (T-009): instructions and memory landmarks.
   * Empty lists when the lesson introduces none.
   */
  introduces: Introduces;
  /** Every `.asm` file in the lesson directory, by name relative to it. */
  files: Record<string, string>;
  /**
   * T-073 (ADR-0021): present when the lesson is a project. Its brief is then the one section
   * (`make`), and `exercises.make` carries the project's file set (starter, files, library).
   */
  project?: Project;
}

/** T-073 (ADR-0021): a project lesson: a brief and milestones, each with its own tests. */
export interface Project {
  /** Markdown: the spec. */
  brief: string;
  /** The `.prg` export's file name, e.g. "pong.prg". */
  export: string;
  /** In order. */
  milestones: Milestone[];
}

export interface Milestone {
  /** Lower case, digits and dashes; also the directory of its reference solution. */
  id: string;
  title: string;
  /** Markdown. */
  description: string;
  /**
   * The milestone's tests as an exercise on the project's file set: `checks`, `runs`, `hints`,
   * `run`, with the project's `starter`, `files` and `library`. `solution` and `solutionFiles`
   * point into the milestone's directory.
   */
  exercise: Exercise;
  /**
   * The complete reference program up to this milestone: the learner's file name → key of
   * `Lesson.files` (`paddle.asm` → `paddle/paddle.asm`), the entry first.
   */
  solution: Record<string, string>;
  /** Frames its runs may last together (the plain run if any, plus each scripted run). */
  frames: number;
}
