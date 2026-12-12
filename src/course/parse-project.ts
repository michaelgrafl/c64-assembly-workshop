// T-073 (ADR-0021): parsing a project lesson, whose front matter has `project:` instead of
// `exercises`. The format is documented in docs/lesson-format.md, "Projects".
import {
  ASSEMBLES_CHECK,
  join,
  list,
  parseChecks,
  parseRunOptions,
  parseRuns,
  record,
  str,
  type CheckSpec,
  type Issues,
  type RunOptions,
  type ScriptedRun,
} from '../checks';
import { isFileName } from './files';
import { parseExerciseKeys } from './keys';
import type { Exercise, Lesson, Milestone, Project } from './lesson';
import { file, parseFileSet, parseHints, parseIntroduces } from './parse';
import { parseQuestions, type Question } from './questions';

/** Frames a milestone's runs may last together: about 1.5 s of emulation (ADR-0021). */
export const MILESTONE_FRAMES = 300;

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EXPORT_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*\.prg$/;
/** Check kinds judged without running the program (as in runChecks). */
const STATIC = new Set<CheckSpec['kind']>(['assembles', 'uses', 'avoids']);

/** Frames a milestone's tests run: the plain run (if any check needs it) plus each scripted run. */
export function milestoneFrames(
  checks: readonly CheckSpec[],
  run: RunOptions,
  runs: readonly ScriptedRun[],
): number {
  const plain = runs.length === 0 || checks.some((c) => !STATIC.has(c.kind));
  return (plain ? run.frames : 0) + runs.reduce((n, r) => n + r.options.frames, 0);
}

type Parsed = Omit<Lesson, 'id' | 'module' | 'number' | 'slug' | 'dir'>;

/** The front matter and body of a project lesson. */
export function parseProjectFront(
  front: Record<string, unknown>,
  body: string,
  files: Record<string, string>,
  issues: Issues,
): Parsed | null {
  const r = record(front, '', issues, {
    required: ['title', 'project'],
    optional: ['review', 'introduces'],
  });
  for (const key of ['exercises', 'predictions', 'quiz']) {
    if (front[key] !== undefined) issues.add(key, 'a project has milestones instead');
  }
  if (!r) return null;
  const title = str(r.title, 'title', issues);
  const brief = body.trim();
  if (brief === '') issues.add('', 'the brief (the text after the front matter) is empty');
  if (/^#\s/m.test(brief.replace(/^(```|~~~)[\s\S]*?^\1/gm, ''))) {
    issues.add('', 'the brief uses a "# " heading; start its headings at "## "');
  }
  const ids = new Set<string>();
  const review: Question[] =
    r.review === undefined ? [] : parseQuestions(r.review, 'review', issues, ids);
  const introduces =
    r.introduces === undefined
      ? { instructions: [], addresses: [] }
      : parseIntroduces(r.introduces, 'introduces', issues);
  const parsed = parseProject(r.project, 'project', issues, files, brief);
  if (!title || !parsed) return null;
  return {
    title,
    sections: [{ step: 'make', markdown: brief }],
    exercises: { make: parsed.make },
    predictions: [],
    quiz: {},
    review,
    introduces,
    files,
    project: parsed.project,
  };
}

function parseProject(
  v: unknown,
  path: string,
  issues: Issues,
  files: Record<string, string>,
  brief: string,
): { project: Project; make: Exercise } | null {
  const r = record(v, path, issues, {
    required: ['starter', 'export', 'milestones'],
    optional: ['files', 'library', 'entry', 'frames', 'stop', 'keys'],
  });
  if (!r) return null;
  const before = issues.list.length;
  // T-116: one `keys` for the whole project, carried by the make exercise (keys.ts).
  const keyMode = parseExerciseKeys(r, path, issues);
  const starter = file(r.starter, join(path, 'starter'), issues, files);
  if (starter !== null && !isFileName(starter)) {
    issues.add(join(path, 'starter'), 'use letters, digits, _, - or /, ending in .asm');
  }
  const set = parseFileSet(r, path, issues, files, starter, null);
  const exportName = str(r.export, join(path, 'export'), issues);
  if (exportName !== null && !EXPORT_NAME.test(exportName)) {
    issues.add(join(path, 'export'), 'a file name such as pong.prg: lower case, digits, dashes');
  }
  const run = parseRunOptions(r, path, issues);
  const library = set.library ?? [];
  const milestones: Milestone[] = [];
  const ids = new Set<string>();
  const raw = list(r.milestones, join(path, 'milestones'), issues) ?? [];
  if (Array.isArray(r.milestones) && raw.length === 0) {
    issues.add(join(path, 'milestones'), 'needs at least one milestone');
  }
  raw.forEach((m, i) => {
    const p = join(join(path, 'milestones'), i);
    const parsed = parseMilestone(m, p, issues, files, run, starter, set, library, ids);
    if (parsed) milestones.push(parsed);
  });
  if (issues.list.length > before || starter === null || exportName === null) return null;
  const last = milestones[milestones.length - 1];
  if (!last) return null;
  const make: Exercise = {
    step: 'make',
    starter,
    ...set,
    solution: last.exercise.solution,
    ...(last.exercise.solutionFiles ? { solutionFiles: last.exercise.solutionFiles } : {}),
    checks: [{ ...ASSEMBLES_CHECK }],
    hints: [],
    run,
    ...keyMode,
  };
  return { project: { brief, export: exportName, milestones }, make };
}

function parseMilestone(
  v: unknown,
  path: string,
  issues: Issues,
  files: Record<string, string>,
  projectRun: RunOptions,
  starter: string | null,
  set: Pick<Exercise, 'files' | 'library'>,
  library: readonly string[],
  ids: Set<string>,
): Milestone | null {
  const r = record(v, path, issues, {
    required: ['id', 'title', 'description'],
    optional: ['checks', 'runs', 'hints', 'frames', 'stop'],
  });
  if (!r) return null;
  const before = issues.list.length;
  const id = str(r.id, join(path, 'id'), issues);
  if (id !== null && !ID.test(id)) {
    issues.add(join(path, 'id'), 'use lower case letters, digits and dashes, e.g. paddle');
  } else if (id !== null && ids.has(id)) {
    issues.add(join(path, 'id'), `"${id}" is used by another milestone`);
  }
  if (id !== null) ids.add(id);
  const title = str(r.title, join(path, 'title'), issues);
  const description = str(r.description, join(path, 'description'), issues);
  if (r.checks === undefined && r.runs === undefined) {
    issues.add(path, 'needs checks, runs or both: a milestone is passed by its tests');
  }
  // The project's frames and stop, unless the milestone gives its own; the entry is the project's.
  const run = parseRunOptions(
    { entry: projectRun.entry, frames: projectRun.frames, stop: projectRun.stop, ...pick(r) },
    path,
    issues,
  );
  const checks =
    r.checks === undefined
      ? [{ ...ASSEMBLES_CHECK }]
      : parseChecks(r.checks, run, join(path, 'checks'), issues);
  const checkIds = new Set(checks.map((c) => c.id));
  const runs =
    r.runs === undefined ? [] : parseRuns(r.runs, run, join(path, 'runs'), issues, checkIds);
  const hints =
    r.hints === undefined ? [] : parseHints(r.hints, join(path, 'hints'), issues, [...checkIds]);
  const frames = milestoneFrames(checks, run, runs);
  if (frames > MILESTONE_FRAMES) {
    issues.add(
      path,
      `its runs last ${frames} frames together, more than the ${MILESTONE_FRAMES} a milestone may take (about 5 ms each on every Assemble & run); shorten runs or drop the plain run`,
    );
  }
  const solution =
    id !== null && ID.test(id) ? solutionDir(id, path, issues, files, starter, library) : null;
  if (
    issues.list.length > before ||
    !id ||
    !title ||
    description === null ||
    !solution ||
    !starter
  ) {
    return null;
  }
  const { [starter]: entryKey, ...others } = solution;
  return {
    id,
    title,
    description,
    exercise: {
      step: 'make',
      starter,
      ...set,
      solution: entryKey!,
      ...(Object.keys(others).length ? { solutionFiles: others } : {}),
      checks,
      hints,
      run,
      ...(r.runs !== undefined ? { runs } : {}),
    },
    solution,
    frames,
  };
}

/** The milestone's `frames` and `stop`, the keys it may override. */
function pick(r: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (r.frames !== undefined) out.frames = r.frames;
  if (r.stop !== undefined) out.stop = r.stop;
  return out;
}

/** The files of directory `<id>/`, by the learner's names, entry first. */
function solutionDir(
  id: string,
  path: string,
  issues: Issues,
  files: Record<string, string>,
  starter: string | null,
  library: readonly string[],
): Record<string, string> | null {
  const prefix = `${id}/`;
  const names = Object.keys(files)
    .filter((f) => f.startsWith(prefix))
    .map((f) => f.slice(prefix.length));
  if (starter === null) return null;
  if (!names.includes(starter)) {
    issues.add(
      path,
      `no reference solution: put the complete program up to this milestone in the directory "${prefix}", with its entry file ${prefix}${starter}`,
    );
    return null;
  }
  const out: Record<string, string> = { [starter]: prefix + starter };
  for (const name of names) {
    if (name === starter) continue;
    if (!isFileName(name)) issues.add(path, `${prefix}${name}: use letters, digits, _, - or /`);
    else if (library.includes(name)) {
      issues.add(path, `${prefix}${name} is a library file; the solution uses the project's own`);
    } else out[name] = prefix + name;
  }
  return out;
}
