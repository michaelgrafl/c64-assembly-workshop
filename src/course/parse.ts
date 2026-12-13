// Parsing and validating a lesson directory. Strict on purpose: lessons are hand-written, and a typo
// must fail the content tests with a message saying where it is, never be silently ignored.
import { parseDocument, visit, type Document } from 'yaml';
import {
  Issues,
  describe,
  int,
  isRecord,
  join,
  list,
  oneOf,
  parseChecks,
  parseRunOptions,
  parseRuns,
  ASSEMBLES_CHECK,
  type ScriptedRun,
  record,
  str,
  suggest,
  FLAG_BITS,
  REGISTERS,
  type Flag,
} from '../checks';
import { DIAGNOSTIC_CODES, MNEMONICS, type Mnemonic } from '../assembler';
import { FILE_NAME_RULE, isFileName } from './files';
import { parseExerciseKeys } from './keys';
import { parseQuestions, type Question } from './questions';
import { parseProjectFront } from './parse-project';
import {
  EXERCISE_STEPS,
  STEPS,
  STEP_TITLES,
  type Exercise,
  type ExerciseStep,
  type Hint,
  type Introduces,
  type Lesson,
  type Measure,
  type Prediction,
} from './lesson';

export const LESSON_FILE = 'lesson.md';

export class LessonError extends Error {
  readonly issues: string[];
  constructor(file: string, issues: string[]) {
    super(
      `${file} has ${issues.length} problem${issues.length === 1 ? '' : 's'}:\n  ${issues.join('\n  ')}`,
    );
    this.name = 'LessonError';
    this.issues = issues;
  }
}

/** Split `---\nYAML\n---\nMarkdown`. Returns the YAML, the body and the body's first line number. */
function splitFrontMatter(
  text: string,
  issues: Issues,
): { yaml: string; body: string; bodyLine: number } | null {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (lines[0] !== '---') {
    issues.add('', 'must start with a line "---" that opens the front matter');
    return null;
  }
  const close = lines.indexOf('---', 1);
  if (close < 0) {
    issues.add('', 'the front matter is never closed with a line "---"');
    return null;
  }
  return {
    yaml: lines.slice(1, close).join('\n'),
    body: lines.slice(close + 1).join('\n'),
    bodyLine: close + 2,
  };
}

/**
 * YAML traps that silently change lesson text (T-090):
 * - In a plain (unquoted) value, a space and `#` start a comment, so
 *   `question: After `cpx #$3a`, …` is cut short at "After `cpx". Lesson front matter has no
 *   comments, so a comment after a plain value is always this mistake.
 * - In a block value (`>-`, `|`), quotes are text: a line starting with `'` shows the quote.
 * - A text with an odd number of backticks was cut short somewhere (or has a stray backtick).
 */
function lintScalars(doc: Document, yaml: string, issues: Issues): void {
  const lineOf = (offset: number) => yaml.slice(0, offset).split('\n').length + 1;
  visit(doc, {
    Scalar(_key, node) {
      const where = `front matter line ${lineOf(node.range?.[0] ?? 0)}`;
      if (node.type === 'PLAIN' && node.comment !== undefined) {
        issues.add(
          where,
          `" #" in an unquoted value starts a YAML comment and cuts the text short at "${String(node.value)}"; put the value in single quotes`,
        );
        return;
      }
      if ((node.type === 'BLOCK_FOLDED' || node.type === 'BLOCK_LITERAL') && node.range) {
        const source = yaml.slice(node.range[0], node.range[1]).split('\n');
        source.forEach((line, i) => {
          if (i > 0 && line.trimStart().startsWith("'")) {
            issues.add(
              `front matter line ${lineOf(node.range![0]) + i}`,
              'a quote at the start of a line in a block value (>-, |) is shown as part of the text; quotes are only needed in a one-line value',
            );
          }
        });
      }
      if (typeof node.value === 'string' && (node.value.match(/`/g)?.length ?? 0) % 2 === 1) {
        issues.add(where, `odd number of backticks in "${node.value}": text cut short?`);
      }
    },
  });
}

/** Split the body into `## Step` sections, in lesson-loop order. */
function parseSections(body: string, firstLine: number, issues: Issues): Lesson['sections'] {
  const sections: Lesson['sections'] = [];
  const titles = STEPS.map((s) => STEP_TITLES[s]);
  let lines: string[] | null = null;
  let inFence = false;
  body.split('\n').forEach((line, i) => {
    const where = `line ${firstLine + i}`;
    if (/^(```|~~~)/.test(line)) inFence = !inFence;
    const heading = inFence ? null : /^(#{1,2})\s+(.*?)\s*$/.exec(line);
    if (heading) {
      const name = heading[2]!;
      const index = titles.indexOf(name);
      if (heading[1] === '#' || index < 0) {
        issues.add(
          where,
          `"${line}" is not a step heading; use one of ${titles.map((t) => `"## ${t}"`).join(', ')}${suggest(name, titles)}` +
            ' (use ### or deeper for headings inside a step)',
        );
        return;
      }
      const step = STEPS[index]!;
      const previous = sections[sections.length - 1]?.step;
      if (previous !== undefined && STEPS.indexOf(previous) >= index) {
        issues.add(
          where,
          `"## ${name}" is out of order or repeated; steps go ${titles.join(', ')}`,
        );
      }
      lines = [];
      sections.push({ step, markdown: '' });
      return;
    }
    if (lines === null) {
      if (line.trim() !== '')
        issues.add(where, 'text before the first step heading (e.g. "## Learn")');
      return;
    }
    lines.push(line);
    sections[sections.length - 1]!.markdown = lines.join('\n').trim();
  });
  for (const s of sections) {
    if (s.markdown === '') issues.add(`## ${STEP_TITLES[s.step]}`, 'section is empty');
  }
  if (sections.length === 0) issues.add('', 'has no step sections ("## Learn", "## Run", ...)');
  return sections;
}

export function file(
  v: unknown,
  path: string,
  issues: Issues,
  files: Record<string, string>,
): string | null {
  const name = str(v, path, issues);
  if (name === null) return null;
  if (files[name] === undefined) {
    const names = Object.keys(files);
    issues.add(
      path,
      `no file "${name}" in the lesson directory${suggest(name, names)}; .asm files there: ${names.join(', ') || 'none'}`,
    );
    return null;
  }
  return name;
}

export function parseHints(v: unknown, path: string, issues: Issues, checkIds: string[]): Hint[] {
  const hints: Hint[] = [];
  (list(v, path, issues) ?? []).forEach((h, i) => {
    const p = join(path, i);
    if (typeof h === 'string') {
      hints.push({ text: h });
      return;
    }
    const r = record(h, p, issues, { required: ['text'], optional: ['check', 'diagnostic'] });
    if (!r) return;
    const text = str(r.text, join(p, 'text'), issues);
    const hint: Hint = { text: text ?? '' };
    if (r.check !== undefined) {
      const id = oneOf(r.check, join(p, 'check'), issues, checkIds);
      if (id) hint.check = id;
    }
    if (r.diagnostic !== undefined) {
      const code = oneOf(r.diagnostic, join(p, 'diagnostic'), issues, DIAGNOSTIC_CODES);
      if (code) hint.diagnostic = code;
    }
    if (hint.check && hint.diagnostic)
      issues.add(p, 'a hint is keyed to a check or a diagnostic, not both');
    hints.push(hint);
  });
  return hints;
}

function parseExercise(
  step: ExerciseStep,
  v: unknown,
  path: string,
  issues: Issues,
  files: Record<string, string>,
  runStarter: string | null,
): Exercise | null {
  const keys = [
    'checks',
    'hints',
    'entry',
    'frames',
    'stop',
    'runs',
    'files',
    'library',
    ...(step === 'run' ? [] : ['solutionFiles']),
    'keys', // T-066
  ];
  // T-070: with scripted runs, the exercise's own checks are optional.
  const scripted = isRecord(v) && v.runs !== undefined;
  const checksKey = scripted ? [] : ['checks'];
  const optional = scripted ? keys : keys.slice(1);
  const r =
    step === 'run'
      ? record(v, path, issues, { required: ['starter', ...checksKey], optional })
      : step === 'modify' && runStarter
        ? record(v, path, issues, {
            required: ['solution', ...checksKey],
            optional: ['starter', ...optional],
          })
        : record(v, path, issues, {
            required: ['starter', 'solution', ...checksKey],
            optional,
          });
  if (!r) return null;
  const before = issues.list.length;
  const starter =
    step === 'modify' && r.starter === undefined && runStarter
      ? runStarter
      : file(r.starter, join(path, 'starter'), issues, files);
  const solution =
    step === 'run' ? starter : file(r.solution, join(path, 'solution'), issues, files);
  if (step !== 'run' && starter !== null && starter === solution) {
    issues.add(join(path, 'solution'), 'must be a different file from the starter');
  }
  const more = parseFileSet(r, path, issues, files, starter, solution);
  const run = parseRunOptions(r, path, issues);
  const keyMode = parseExerciseKeys(r, path, issues); // T-066
  const checks =
    scripted && r.checks === undefined
      ? [{ ...ASSEMBLES_CHECK }]
      : parseChecks(r.checks, run, join(path, 'checks'), issues);
  const ids = new Set(checks.map((c) => c.id));
  const runs: ScriptedRun[] = scripted
    ? parseRuns(r.runs, run, join(path, 'runs'), issues, ids)
    : [];
  const hints =
    r.hints === undefined ? [] : parseHints(r.hints, join(path, 'hints'), issues, [...ids]);
  if (issues.list.length > before || starter === null || solution === null) return null;
  return {
    step,
    starter,
    solution,
    ...more,
    checks,
    hints,
    run,
    ...(scripted ? { runs } : {}),
    ...keyMode,
  };
}

/** A list of lesson file names, each a valid name for the learner's tabs (T-071). */
function fileList(
  v: unknown,
  path: string,
  issues: Issues,
  files: Record<string, string>,
): string[] {
  const out: string[] = [];
  (list(v, path, issues) ?? []).forEach((f, i) => {
    const name = file(f, join(path, i), issues, files);
    if (name === null) return;
    if (!isFileName(name)) issues.add(join(path, i), FILE_NAME_RULE);
    else if (out.includes(name)) issues.add(join(path, i), `"${name}" is listed twice`);
    else out.push(name);
  });
  return out;
}

/** `files`, `library` and `solutionFiles` of an exercise (T-071, ADR-0019). */
export function parseFileSet(
  r: Record<string, unknown>,
  path: string,
  issues: Issues,
  files: Record<string, string>,
  starter: string | null,
  solution: string | null,
): Pick<Exercise, 'files' | 'library' | 'solutionFiles'> {
  const out: Pick<Exercise, 'files' | 'library' | 'solutionFiles'> = {};
  const more = r.files === undefined ? [] : fileList(r.files, join(path, 'files'), issues, files);
  const library =
    r.library === undefined ? [] : fileList(r.library, join(path, 'library'), issues, files);
  const used = (name: string) => name === starter || name === solution;
  more.forEach((f, i) => {
    if (used(f)) issues.add(join(join(path, 'files'), i), 'is already the starter or the solution');
  });
  library.forEach((f, i) => {
    if (used(f) || more.includes(f))
      issues.add(join(join(path, 'library'), i), "is already one of the learner's files");
  });
  if (starter !== null && !isFileName(starter) && (more.length || library.length)) {
    issues.add(join(path, 'starter'), FILE_NAME_RULE);
  }
  if (r.files !== undefined) out.files = more;
  if (r.library !== undefined) out.library = library;
  if (r.solutionFiles !== undefined) {
    const p = join(path, 'solutionFiles');
    const map: Record<string, string> = {};
    if (!isRecord(r.solutionFiles)) issues.add(p, 'must be a map from file name to lesson file');
    else {
      for (const [name, v] of Object.entries(r.solutionFiles)) {
        const target = file(v, join(p, name), issues, files);
        if (!isFileName(name)) issues.add(join(p, name), FILE_NAME_RULE);
        else if (used(name) || library.includes(name))
          issues.add(join(p, name), 'is the starter or a library file, not one of the other files');
        else if (target !== null) map[name] = target;
      }
    }
    out.solutionFiles = map;
  }
  return out;
}

function parseMeasure(v: unknown, path: string, issues: Issues): Measure | null {
  if (!isRecord(v)) {
    issues.add(
      path,
      `expected a mapping such as { kind: register, register: x }, got ${describe(v)}`,
    );
    return null;
  }
  const kind = oneOf(v.kind, join(path, 'kind'), issues, [
    'register',
    'flag',
    'memory',
    'executions',
    'sid',
  ] as const);
  switch (kind) {
    case 'register': {
      record(v, path, issues, { required: ['kind', 'register'] });
      const register = oneOf(v.register, join(path, 'register'), issues, REGISTERS);
      return register && { kind, register };
    }
    case 'flag': {
      record(v, path, issues, { required: ['kind', 'flag'] });
      const flag = oneOf(v.flag, join(path, 'flag'), issues, Object.keys(FLAG_BITS) as Flag[]);
      return flag && { kind, flag };
    }
    case 'memory': {
      record(v, path, issues, { required: ['kind', 'address'] });
      const address = int(v.address, join(path, 'address'), issues, 0, 0xffff);
      return address === null ? null : { kind, address };
    }
    case 'sid': {
      record(v, path, issues, { required: ['kind'], optional: ['register', 'envelope'] });
      if ((v.register === undefined) === (v.envelope === undefined)) {
        issues.add(
          path,
          'sid needs either register (a SID register, $d400 to $d418) or envelope (a voice, 1 to 3)',
        );
        return null;
      }
      if (v.register !== undefined) {
        const register = int(v.register, join(path, 'register'), issues, 0xd400, 0xd418);
        return register === null ? null : { kind, register };
      }
      const envelope = int(v.envelope, join(path, 'envelope'), issues, 1, 3);
      return envelope === null ? null : { kind, envelope };
    }
    case 'executions': {
      record(v, path, issues, { required: ['kind'], optional: ['label', 'line'] });
      if ((v.label === undefined) === (v.line === undefined)) {
        issues.add(
          path,
          'executions needs either label (a label in the program) or line (a line number in the starter)',
        );
        return null;
      }
      if (v.label !== undefined) {
        const label = str(v.label, join(path, 'label'), issues);
        return label === null ? null : { kind, label };
      }
      const line = int(v.line, join(path, 'line'), issues, 1, 100_000);
      return line === null ? null : { kind, line };
    }
    default:
      return null;
  }
}

function parsePredictions(v: unknown, path: string, issues: Issues): Prediction[] {
  const out: Prediction[] = [];
  const ids = new Set<string>();
  (list(v, path, issues) ?? []).forEach((raw, i) => {
    const p = join(path, i);
    const r = record(raw, p, issues, {
      required: ['id', 'question', 'answer', 'measure'],
      optional: ['explain'],
    });
    if (!r) return;
    const before = issues.list.length;
    const id = str(r.id, join(p, 'id'), issues);
    if (id !== null && ids.has(id))
      issues.add(join(p, 'id'), `"${id}" is used by another prediction`);
    if (id !== null) ids.add(id);
    const question = str(r.question, join(p, 'question'), issues);
    const answer = int(r.answer, join(p, 'answer'), issues, 0, 0xffffff);
    const measure = parseMeasure(r.measure, join(p, 'measure'), issues);
    const explain =
      r.explain === undefined ? undefined : str(r.explain, join(p, 'explain'), issues);
    if (issues.list.length > before || !id || !question || answer === null || !measure) return;
    const format =
      typeof r.answer === 'string' && r.answer.trim().startsWith('$') ? 'hex' : 'decimal';
    out.push({ id, question, answer, format, measure, ...(explain ? { explain } : {}) });
  });
  return out;
}

const DIR_NAME = /^(\d+)\.(\d+)-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MODULE_DIR = /^module-(\d+)$/;

/**
 * Parse the lesson in directory `dir` (e.g. "content/module-2/2.3-indexing-with-x") from its files
 * (`lesson.md` and `.asm` files, keyed by name relative to `dir`). Throws a LessonError that lists
 * every problem found.
 */
export function parseLesson(dir: string, dirFiles: Record<string, string>): Lesson {
  const issues = new Issues();
  const where = `${dir}/${LESSON_FILE}`;
  const parts = dir.split('/');
  const slug = parts[parts.length - 1] ?? '';
  const moduleDir = parts[parts.length - 2] ?? '';
  const name = DIR_NAME.exec(slug);
  const mod = MODULE_DIR.exec(moduleDir);
  if (!name)
    issues.add(
      'directory',
      `"${slug}" should look like "2.3-indexing-with-x" (lesson id, dash, lower-case words)`,
    );
  if (!mod) issues.add('directory', `"${moduleDir}" should look like "module-2"`);
  if (name && mod && Number(name[1]) !== Number(mod[1])) {
    issues.add('directory', `lesson ${name[1]}.${name[2]} is in ${moduleDir}`);
  }

  const files: Record<string, string> = {};
  for (const [f, text] of Object.entries(dirFiles)) {
    if (f.endsWith('.asm')) files[f] = text;
    else if (f !== LESSON_FILE)
      issues.add(f, `unexpected file in a lesson directory (only ${LESSON_FILE} and .asm files)`);
  }

  const text = dirFiles[LESSON_FILE];
  let lesson: Parsed | null = null;
  if (text === undefined) {
    issues.add('', `missing ${LESSON_FILE}`);
  } else {
    const split = splitFrontMatter(text, issues);
    if (split) {
      const doc = parseDocument(split.yaml, { uniqueKeys: true, prettyErrors: true });
      for (const e of [...doc.errors, ...doc.warnings]) {
        const line = e.linePos?.[0]?.line;
        issues.add(
          line ? `front matter line ${line + 1}` : 'front matter',
          e.message.split('\n')[0]!,
        );
      }
      if (!doc.errors.length) lintScalars(doc, split.yaml, issues);
      const front: unknown = doc.errors.length ? null : doc.toJS();
      if (isRecord(front) && front.project !== undefined) {
        // T-073 (ADR-0021): a project lesson: a brief and milestones (parse-project.ts).
        lesson = parseProjectFront(front, split.body, files, issues);
      } else {
        const sections = parseSections(split.body, split.bodyLine, issues);
        lesson = front === null ? null : parseFront(front, sections, files, issues);
      }
    }
  }
  if (!issues.ok || !lesson || !name || !mod) throw new LessonError(where, issues.list);
  return {
    ...lesson,
    id: `${Number(name[1])}.${Number(name[2])}`,
    module: Number(name[1]),
    number: Number(name[2]),
    slug,
    dir,
  };
}

type Parsed = Omit<Lesson, 'id' | 'module' | 'number' | 'slug' | 'dir'>;

function parseFront(
  front: unknown,
  sections: Lesson['sections'],
  files: Record<string, string>,
  issues: Issues,
): Parsed | null {
  const r = record(front, '', issues, {
    required: ['title'],
    optional: ['exercises', 'predictions', 'quiz', 'review', 'introduces'],
  });
  if (!r) return null;
  const title = str(r.title, 'title', issues);
  const present = new Set(sections.map((s) => s.step));

  // Questions: the quiz (by step) and the review bank. Ids are unique across both.
  const ids = new Set<string>();
  const quiz: Lesson['quiz'] = {};
  if (r.quiz !== undefined) {
    const q = record(r.quiz, 'quiz', issues, { optional: STEPS });
    for (const step of STEPS) {
      if (q?.[step] === undefined) continue;
      if (!present.has(step)) {
        issues.add(
          join('quiz', step),
          `there is no "## ${STEP_TITLES[step]}" section to ask it in`,
        );
      }
      quiz[step] = parseQuestions(q[step], join('quiz', step), issues, ids);
    }
    if (q && Object.keys(q).length === 0)
      issues.add('quiz', 'needs questions for at least one step');
  }
  const review: Question[] =
    r.review === undefined ? [] : parseQuestions(r.review, 'review', issues, ids);

  const introduces =
    r.introduces === undefined
      ? { instructions: [], addresses: [] }
      : parseIntroduces(r.introduces, 'introduces', issues);

  const exercises: Lesson['exercises'] = {};
  if (r.exercises === undefined && r.quiz === undefined) {
    issues.add('exercises', 'missing (only a lesson with a quiz can do without exercises)');
  }
  const ex =
    r.exercises === undefined
      ? null
      : record(r.exercises, 'exercises', issues, { optional: EXERCISE_STEPS });
  if (ex) {
    const runRaw = isRecord(ex.run) ? ex.run : null;
    const runStarter =
      runRaw && typeof runRaw.starter === 'string' && files[runRaw.starter] !== undefined
        ? runRaw.starter
        : null;
    for (const step of EXERCISE_STEPS) {
      if (ex[step] === undefined) continue;
      const e = parseExercise(step, ex[step], join('exercises', step), issues, files, runStarter);
      if (!e) continue;
      // A Modify exercise that takes Run's starter also takes its other files (T-071).
      const run = exercises.run;
      const inherits = step === 'modify' && isRecord(ex.modify) && ex.modify.starter === undefined;
      if (inherits && run?.files && !e.files) e.files = run.files;
      if (inherits && run?.library && !e.library) e.library = run.library;
      exercises[step] = e;
    }
    if (Object.keys(ex).length === 0)
      issues.add('exercises', 'needs at least one of run, modify, make');
  }
  const predictions =
    r.predictions === undefined ? [] : parsePredictions(r.predictions, 'predictions', issues);

  // Sections and exercises must match up.
  for (const step of EXERCISE_STEPS) {
    if (ex?.[step] !== undefined && !present.has(step)) {
      issues.add(join('exercises', step), `has no "## ${STEP_TITLES[step]}" section in the text`);
    }
    if (present.has(step) && ex?.[step] === undefined) {
      issues.add(
        `## ${STEP_TITLES[step]}`,
        `section has no exercise (exercises.${step} in the front matter)`,
      );
    }
  }
  if (r.predictions !== undefined && !present.has('predict')) {
    issues.add('predictions', 'there is no "## Predict" section to ask them in');
  }
  if (present.has('predict') && predictions.length === 0 && r.predictions === undefined) {
    issues.add('## Predict', 'section has no predictions (predictions in the front matter)');
  }
  if (r.predictions !== undefined && ex?.run === undefined) {
    issues.add('predictions', 'are measured on the Run exercise, but there is none');
  }
  if (!title) return null;
  return { title, sections, exercises, predictions, quiz, review, introduces, files };
}

/** `introduces: { instructions: [lda, sta], addresses: [$d020] }`; both keys optional. */
export function parseIntroduces(v: unknown, path: string, issues: Issues): Introduces {
  const out: Introduces = { instructions: [], addresses: [] };
  const r = record(v, path, issues, { optional: ['instructions', 'addresses'] });
  if (!r) return out;
  if (r.instructions !== undefined) {
    const p = join(path, 'instructions');
    (list(r.instructions, p, issues) ?? []).forEach((m, i) => {
      const s = typeof m === 'string' ? m.toLowerCase() : null;
      if (s === null || !MNEMONICS.includes(s)) {
        const hint = s !== null ? suggest(s, MNEMONICS) : '';
        issues.add(
          join(p, i),
          `expected an instruction name such as dex, got ${describe(m)}${hint}`,
        );
      } else if (out.instructions.includes(s as Mnemonic)) {
        issues.add(join(p, i), `${s} is listed twice`);
      } else out.instructions.push(s as Mnemonic);
    });
  }
  if (r.addresses !== undefined) {
    const p = join(path, 'addresses');
    (list(r.addresses, p, issues) ?? []).forEach((a, i) => {
      const n = int(a, join(p, i), issues, 0, 0xffff);
      if (n === null) return;
      if (out.addresses.includes(n)) issues.add(join(p, i), `${String(a)} is listed twice`);
      else out.addresses.push(n);
    });
  }
  if (Object.keys(r).length === 0) issues.add(path, 'needs instructions or addresses');
  return out;
}
