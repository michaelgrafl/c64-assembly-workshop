// "Copy for AI chat" (ADR-0001, T-008): everything an outside AI chat needs to help with the
// learner's program, as Markdown the learner pastes into any chat and then adds a question to.
// Pure TS, no DOM: the UI gathers the inputs and puts the result on the clipboard.
//
// The text is a prompt for a model that knows nothing about this app, and the learner reads it
// too. So it says what the learner is trying to do and what happened, in plain Markdown, and
// leaves out what a helper does not need: the reference solution, hints the learner has not
// revealed, and memory no failing check looks at.
import type { AssembleResult, Diagnostic } from '../assembler';
import {
  FLAG_BITS,
  STUB_FILE,
  defaultMask,
  describeAddress,
  hex2,
  hex4,
  plural,
  type CheckResult,
  type CheckSpec,
  type Condition,
  type Flag,
  type Outcome,
} from '../checks';
import type { CpuState } from '../emulator';
import { assembleExercise, type CheckResponse } from './check-service';
import { editableFiles, libraryFiles } from './files';
import { STEP_TITLES, type Exercise, type ExerciseStep, type Lesson } from './lesson';
import type { ExerciseProgress } from './progress';

/** The opening instruction: hints and questions, or a straight answer. */
export type AiMode = 'hints' | 'answer';

export interface AiExportLesson {
  id: string;
  title: string;
  /** "Make", "Modify", … */
  stepTitle: string;
  /** T-073: replaces "<stepTitle> step" in the heading, e.g. "project, milestone 2 of 6". */
  part?: string;
  /** The step's text from the lesson: the task. Markdown. */
  task: string;
  /** The exercise's checks, to find the memory the failing ones look at. */
  checks: readonly CheckSpec[];
  /** Hints the learner has already revealed, in the order revealed. Never the others. */
  revealedHints: readonly string[];
}

export interface AiExportResults {
  results: readonly CheckResult[];
  /** How the check run ended, if it ran the program. */
  outcome?: Outcome | null;
  /** CPU cycles from the first instruction to the end of the check run. */
  cycles?: number | null;
  /**
   * The results belong to an older version of the code than the one exported ('changed'), or
   * come from an earlier session and may ('unknown').
   */
  stale?: 'changed' | 'unknown' | null;
}

export interface AiExportMachine {
  /** When the state was taken, completing "Machine state …", e.g. "when the checks finished". */
  when: string;
  cpu: CpuState;
  /** All 64 KB as the CPU saw them (`Machine.read`). */
  memory: Uint8Array;
  /** Memory when the program started, to show what `unchanged` checks found changed. */
  start?: Uint8Array | null;
}

/** One executed instruction of the debugger's trace (T-006), oldest first. */
export interface TraceEntry {
  pc: number;
  /** The instruction as disassembled or as written, e.g. "sta $d800,x". */
  instruction: string;
  /** Registers after it ran. */
  a: number;
  x: number;
  y: number;
  flags: number;
  /** "colour.asm line 13", when the instruction is in the learner's program. */
  source?: string;
}

export interface AiExportInput {
  mode: AiMode;
  /** Absent when the learner uses the workbench outside a lesson. */
  lesson?: AiExportLesson | null;
  /** The learner's files and the one assembled. */
  files: Record<string, string>;
  main: string;
  /** Files of `files` the course provides and the learner cannot change (T-071). */
  readOnly?: readonly string[];
  /** The current code, assembled as it is run. */
  program: AssembleResult;
  /** How the program is started, e.g. "RUN" for a lesson's `10 SYS 2064` stub, or "SYS 49152". */
  startedWith: string;
  results?: AiExportResults | null;
  machine?: AiExportMachine | null;
  /** Included only when given and non-empty. */
  trace?: readonly TraceEntry[] | null;
}

/** Limits that keep the text short for a big program with many checks. */
export const AI_EXPORT_LIMITS = {
  /** Assembler messages listed; the rest are counted. */
  diagnostics: 8,
  /** Rows of memory per failing check and in all. */
  rowsPerCheck: 3,
  rows: 9,
  /** Bytes per memory row. */
  rowBytes: 16,
  /** A range this short is shown whole. */
  wholeRange: 48,
  /** Instructions of the trace, the most recent ones. */
  trace: 16,
} as const;

const OPENING: Record<AiMode, string> = {
  hints:
    "I'm learning Commodore 64 6502 assembly with a self-paced course, and I'm stuck. Please act " +
    'as a tutor: give me hints and ask me questions that lead me to the problem, one step at a ' +
    "time. Don't write the corrected code for me.",
  answer:
    "I'm learning Commodore 64 6502 assembly with a self-paced course, and I'm stuck. Please tell " +
    'me what is wrong and show me the corrected code, with a short explanation of why it works.',
};

/** The Markdown for the clipboard. */
export function aiChatExport(input: AiExportInput): string {
  const { lesson } = input;
  const out: string[] = [OPENING[input.mode], '', setupText(input)];

  if (lesson) {
    const part = lesson.part ?? `${lesson.stepTitle} step`;
    out.push('', `## Lesson ${lesson.id}: ${lesson.title} (${part})`, '');
    out.push(lesson.task.trim());
  }

  const names = learnerFiles(input);
  out.push('', names.length === 1 ? '## My code' : '## My code (' + names.length + ' files)');
  const readOnly = new Set(input.readOnly ?? []);
  for (const name of names) {
    const note =
      name === input.main && names.length > 1
        ? ' (main file)'
        : readOnly.has(name)
          ? ' (provided by the course, read-only)'
          : '';
    out.push('', `\`${name}\`${note}:`);
    out.push('', fence(input.files[name] ?? '', 'asm'));
  }

  out.push('', '## Result', '');
  out.push(...assemblyLines(input));
  if (lesson) out.push(...resultLines(input));

  if (lesson?.revealedHints.length) {
    out.push('', '## Hints the course already gave me', '');
    for (const h of lesson.revealedHints) out.push(bullet(h));
  }

  if (input.machine) out.push('', ...machineLines(input.machine, input));

  const trace = input.trace?.slice(-AI_EXPORT_LIMITS.trace) ?? [];
  if (trace.length) out.push('', ...traceLines(trace, input.trace!.length));

  out.push('', '## My question', '', '<type your question here>');
  return out.join('\n') + '\n';
}

function setupText(input: AiExportInput): string {
  const how =
    input.startedWith === 'RUN'
      ? 'a BASIC line `10 SYS 2064` is put in front of it at $0801, and it is started with RUN'
      : `it is started from BASIC with \`${input.startedWith}\``;
  return (
    'My setup: the course assembles my code with its own assembler, which accepts a subset of ' +
    `64tass syntax, and runs it on an emulated PAL C64: ${how}, so \`rts\` returns to BASIC.` +
    (input.lesson
      ? ' The course checks the result automatically by running the program and comparing memory and registers when it ends.'
      : '')
  );
}

/**
 * The learner's files: the main file first, then the ones the program includes, in assembly
 * order, then every other file (T-071: all of them, a file not included yet may be the problem).
 */
function learnerFiles(input: AiExportInput): string[] {
  const used = new Set<string>([input.main]);
  for (const l of input.program.listing) if (l.file !== STUB_FILE) used.add(l.file);
  for (const d of input.program.diagnostics) if (d.file !== STUB_FILE) used.add(d.file);
  for (const f of Object.keys(input.files)) used.add(f);
  return [...used].filter((f) => f in input.files && f !== STUB_FILE);
}

function assemblyLines(input: AiExportInput): string[] {
  const own = input.program.diagnostics.filter((d) => d.file !== STUB_FILE);
  const errors = own.filter((d) => d.severity === 'error');
  const warnings = own.length - errors.length;
  const lines: string[] = [];
  if (errors.length) {
    lines.push(
      `- The assembler reports ${plural(errors.length, 'error')}` +
        (warnings ? ` and ${plural(warnings, 'warning')}` : '') +
        ':',
    );
  } else {
    lines.push(
      `- Assembled OK: ${sizeText(input.program)}` +
        (warnings ? `, with ${plural(warnings, 'warning')}:` : ''),
    );
  }
  const max = AI_EXPORT_LIMITS.diagnostics;
  for (const d of own.slice(0, max)) lines.push('  ' + diagnosticText(d, input.files));
  if (own.length > max) lines.push(`  - … and ${own.length - max} more`);
  return lines;
}

function diagnosticText(d: Diagnostic, files: Record<string, string>): string {
  const source = files[d.file]?.split('\n')[d.line - 1]?.trim();
  return (
    `- ${d.file} line ${d.line}${source ? ` (\`${source.replace(/`/g, "'")}\`)` : ''}: ` +
    `${d.severity}: ${d.message}` +
    (d.hint ? ` ${d.hint}` : '')
  );
}

/** Bytes and first address of the learner's own code (not the BASIC stub). */
function sizeText(program: AssembleResult): string {
  let bytes = 0;
  let first = Infinity;
  for (const l of program.listing) {
    if (l.file === STUB_FILE || l.bytes.length === 0 || l.address === null) continue;
    bytes += l.bytes.length;
    first = Math.min(first, l.address);
  }
  return bytes ? `${plural(bytes, 'byte')} at ${hex4(first)}` : 'no bytes of code';
}

const OUTCOME: Record<Outcome, string> = {
  returned: 'returned to BASIC',
  timeout: 'was still running when the time limit ran out',
  finished: 'ran for its full time',
  jam: 'crashed (the CPU hit a JAM opcode)',
  'not-started': 'never started',
};

function resultLines(input: AiExportInput): string[] {
  const r = input.results;
  if (!r || r.results.length === 0) return ["- I haven't run the checks yet."];
  const lines: string[] = [];
  const stale =
    r.stale === 'changed'
      ? ' (from my last run; I have changed the code since)'
      : r.stale === 'unknown'
        ? ' (from an earlier run; I may have changed the code since)'
        : '';
  const assembles = r.results.find((c) => c.kind === 'assembles');
  if (assembles?.status === 'fail') {
    // The assembler messages above say why; every other check is skipped.
    lines.push(`- The checks could not run: ${assembles.detail.replace(/\.$/, '')}${stale}.`);
    return lines;
  }
  const passing = r.results.filter((c) => c.status === 'pass').length;
  let run = `- Checks: ${passing} of ${r.results.length} pass${stale}`;
  if (r.outcome) {
    run += `; in the check run the program ${OUTCOME[r.outcome]}`;
    if (r.outcome === 'returned' && r.cycles != null) run += ` after ${plural(r.cycles, 'cycle')}`;
  }
  lines.push(run + '.');
  for (const c of r.results) {
    if (c.kind === 'assembles') continue;
    // T-070: checks of a scripted run say which run ("With the joystick held left: ...")
    const title = c.run ? `${c.run}: ${c.title}` : c.title;
    if (c.status === 'pass') lines.push(`- PASS: ${title}`);
    else if (c.status === 'fail')
      lines.push(`- FAIL: ${title} (requires ${c.expected}): ${c.detail}`);
    else lines.push(`- NOT RUN: ${title} (${c.detail})`);
  }
  return lines;
}

const FLAG_ORDER: Flag[] = ['n', 'v', 'd', 'i', 'z', 'c'];

/** `Z,C`: the flags that are set, or `-`. */
function setFlags(p: number): string {
  const set = FLAG_ORDER.filter((f) => (p >> FLAG_BITS[f]) & 1).map((f) => f.toUpperCase());
  return set.length ? set.join(',') : '-';
}

function cpuText(cpu: CpuState, input: AiExportInput): string {
  const flags = FLAG_ORDER.map((f) => `${f.toUpperCase()}=${(cpu.flags >> FLAG_BITS[f]) & 1}`);
  return (
    `A=${hex2(cpu.a)} X=${hex2(cpu.x)} Y=${hex2(cpu.y)} SP=${hex2(cpu.sp)} ` +
    `PC=${hex4(cpu.pc)}${pcWhere(cpu.pc, input)}\n` +
    `Flags: ${flags.join(' ')}`
  );
}

function pcWhere(pc: number, input: AiExportInput): string {
  const loc = input.program.addressToLine.get(pc);
  if (loc && loc.file !== STUB_FILE) {
    const source = input.files[loc.file]?.split('\n')[loc.line - 1]?.trim();
    return ` (${loc.file} line ${loc.line}${source ? `: ${source}` : ''})`;
  }
  return ' (outside my program)';
}

function machineLines(m: AiExportMachine, input: AiExportInput): string[] {
  const lines = [`## Machine state ${m.when}`, '', '```', cpuText(m.cpu, input)];
  const dumps = memoryDumps(m, input);
  if (dumps.length) lines.push(...dumps);
  lines.push('```');
  return lines;
}

/** A state condition a failing check looks at, with the check's title. */
interface Looked {
  title: string;
  condition: Extract<Condition, { kind: 'memory' | 'unchanged' }>;
}

function failingMemoryChecks(input: AiExportInput): Looked[] {
  const failing = new Set(
    (input.results?.results ?? []).filter((r) => r.status === 'fail').map((r) => r.id),
  );
  const looked: Looked[] = [];
  for (const c of input.lesson?.checks ?? []) {
    if (!failing.has(c.id)) continue;
    const condition = c.kind === 'within' ? c.condition : c;
    if (condition.kind === 'memory' || condition.kind === 'unchanged') {
      looked.push({ title: c.title, condition });
    }
  }
  return looked;
}

/** Addresses in the range where the check's condition does not hold. */
function wrongAddresses(c: Looked['condition'], m: AiExportMachine): number[] {
  const wrong: number[] = [];
  const { start, end } = c.range;
  for (let a = start; a <= end; a++) {
    const mask = c.mask ?? defaultMask(a);
    const now = m.memory[a]! & mask;
    if (c.kind === 'memory') {
      const want = typeof c.equals === 'number' ? c.equals : c.equals[a - start];
      if (want !== undefined && now !== (want & mask)) wrong.push(a);
    } else if (m.start) {
      if (c.except.some((r) => a >= r.start && a <= r.end)) continue;
      if (now !== (m.start[a]! & mask)) wrong.push(a);
    }
  }
  return wrong;
}

function memoryDumps(m: AiExportMachine, input: AiExportInput): string[] {
  const { rowBytes, rowsPerCheck, wholeRange } = AI_EXPORT_LIMITS;
  let budget = AI_EXPORT_LIMITS.rows;
  const lines: string[] = [];
  for (const { title, condition: c } of failingMemoryChecks(input)) {
    if (budget <= 0) break;
    const { start, end } = c.range;
    const wrong = wrongAddresses(c, m);
    // Rows, counted from the start of the range: all of a short range, else those with problems.
    let rows: number[];
    if (end - start + 1 <= wholeRange) {
      rows = [];
      for (let a = start; a <= end; a += rowBytes) rows.push(a);
    } else {
      rows = [...new Set(wrong.map((a) => start + Math.floor((a - start) / rowBytes) * rowBytes))];
      if (rows.length === 0) rows = [start];
    }
    const shown = rows.slice(0, Math.min(rowsPerCheck, budget));
    budget -= shown.length;
    const masked = defaultMask(start) !== 0xff || (c.mask !== undefined && c.mask !== 0xff);
    const what =
      c.kind === 'memory'
        ? `expected ${expectedText(c)}`
        : `should be unchanged${wrong.length ? `; ${plural(wrong.length, 'byte')} changed` : ''}`;
    lines.push('', `; ${title}: ${rangeLabel(start, end)}, ${what}`);
    if (masked) lines.push(`; (only the low 4 bits count here, so only those are shown)`);
    for (const row of shown) {
      const rowEnd = Math.min(end, row + rowBytes - 1);
      const bytes: string[] = [];
      for (let a = row; a <= rowEnd; a++) {
        const mask = c.mask ?? defaultMask(a);
        bytes.push(hex2(m.memory[a]! & mask).slice(1));
      }
      const where = describeAddress(row);
      const text = bytes.join(' ').padEnd(rowBytes * 3 - 1);
      lines.push(`${hex4(row)}: ${where ? `${text}   ; ${where}` : bytes.join(' ')}`);
      if (c.kind === 'unchanged' && m.start) {
        const before: string[] = [];
        for (let a = row; a <= rowEnd; a++) {
          before.push(hex2(m.start[a]! & (c.mask ?? defaultMask(a))).slice(1));
        }
        lines.push(`  was: ${before.join(' ')}`);
      }
    }
    const hidden = rows.length - shown.length;
    if (hidden > 0) lines.push(`; … ${plural(hidden, 'more row')} with differences not shown`);
  }
  return lines;
}

function rangeLabel(start: number, end: number): string {
  return start === end ? hex4(start) : `${hex4(start)}-${hex4(end)}`;
}

function expectedText(c: Extract<Condition, { kind: 'memory' }>): string {
  if (typeof c.equals === 'number') return `all ${hex2(c.equals)}`;
  const shown = c.equals.slice(0, AI_EXPORT_LIMITS.rowBytes).map((b) => hex2(b).slice(1));
  return shown.join(' ') + (c.equals.length > shown.length ? ' …' : '');
}

function traceLines(trace: readonly TraceEntry[], total: number): string[] {
  const lines = [
    `## The last ${plural(trace.length, 'instruction')} executed (oldest first${total > trace.length ? `, of ${total}` : ''})`,
    '',
    '```',
  ];
  const width = Math.max(...trace.map((t) => t.instruction.length));
  for (const t of trace) {
    lines.push(
      `${hex4(t.pc)}  ${t.instruction.padEnd(width)}  ` +
        `A=${hex2(t.a)} X=${hex2(t.x)} Y=${hex2(t.y)} flags=${setFlags(t.flags).padEnd(11)}` +
        (t.source ? `  ; ${t.source}` : ''),
    );
  }
  lines.push('```');
  return lines;
}

/** A fenced code block whose fence does not occur in the text. */
function fence(text: string, lang: string): string {
  let ticks = '```';
  while (text.includes(ticks)) ticks += '`';
  return `${ticks}${lang}\n${text.replace(/\n+$/, '')}\n${ticks}`;
}

/** A Markdown list item; continuation lines indented under it. */
function bullet(text: string): string {
  return '- ' + text.trim().replace(/\n/g, '\n  ');
}

const sameBytes = (a: Uint8Array | null, b: Uint8Array | null) =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((x, i) => x === b[i]));

const MACHINE_WHEN: Record<Outcome, string> = {
  returned: 'when my program returned to BASIC (end of the check run)',
  timeout: 'when the check run stopped my program (it was still running)',
  finished: 'at the end of the check run',
  jam: 'when the CPU crashed (end of the check run)',
  'not-started': 'at the end of the check run',
};

export interface ExerciseExportArgs {
  mode: AiMode;
  lesson: Lesson;
  step: ExerciseStep;
  /**
   * The learner's code for the exercise: the entry file's text, or all their editable files with
   * the entry under the starter's name (T-071).
   */
  code: string | Record<string, string>;
  ep: ExerciseProgress;
  /** The latest check run of this exercise in this session, if any. */
  response: CheckResponse | null;
  /** The visible machine, when the learner paused it: replaces the check run's end state. */
  paused?: AiExportMachine | null;
  trace?: readonly TraceEntry[] | null;
  /**
   * T-073: in a project (step `make`), the milestone the learner works on: its description, tests
   * and hints are exported, with the brief as the task. `ep` and `response` are the milestone's.
   */
  milestone?: string;
}

/**
 * The learner's files (editable and library, T-071) and any other lesson file the program
 * includes; never the lesson's other files, such as reference solutions.
 */
function exportFiles(
  lesson: Lesson,
  e: Exercise,
  code: string | Record<string, string>,
  program: AssembleResult,
): Record<string, string> {
  const files = { ...editableFiles(lesson, e, code), ...libraryFiles(lesson, e) };
  for (const l of program.listing) {
    const text = lesson.files[l.file];
    if (!(l.file in files) && text !== undefined) files[l.file] = text;
  }
  return files;
}

/** The export input for a lesson exercise, from what the course pane has at hand. */
export function exerciseExportInput(a: ExerciseExportArgs): AiExportInput {
  const files = a.lesson.exercises[a.step];
  if (!files) throw new Error(`lesson ${a.lesson.id} has no ${a.step} exercise`);
  // T-073: a project's milestone has its own tests and hints on the project's files.
  const ms = a.lesson.project?.milestones ?? [];
  const index = a.milestone === undefined ? -1 : ms.findIndex((m) => m.id === a.milestone);
  const milestone = ms[index] ?? null;
  const e = milestone?.exercise ?? files;
  const program = assembleExercise(a.lesson, a.step, a.code);
  const response =
    a.response?.step === a.step && a.response.milestone === a.milestone ? a.response : null;
  const fresh = response !== null && sameBytes(response.prg, program.prg);
  const results: AiExportResults | null = response
    ? {
        results: response.results,
        outcome: response.outcome,
        cycles: response.cycles,
        stale: fresh ? null : 'changed',
      }
    : a.ep.results?.length
      ? { results: a.ep.results, stale: 'unknown' }
      : null;
  const end =
    fresh && response.end
      ? {
          when: MACHINE_WHEN[response.outcome ?? 'finished'],
          cpu: response.end.cpu,
          memory: response.end.memory,
          start: response.end.start,
        }
      : null;
  return {
    mode: a.mode,
    lesson: {
      id: a.lesson.id,
      title: a.lesson.title,
      stepTitle: STEP_TITLES[a.step],
      ...(milestone ? { part: `a project, milestone ${index + 1} of ${ms.length}` } : {}),
      task:
        (a.lesson.sections.find((s) => s.step === a.step)?.markdown ?? '') +
        (milestone
          ? `\n\n### Milestone ${index + 1} of ${ms.length}: ${milestone.title}\n\n${milestone.description.trim()}`
          : ''),
      checks: e.checks,
      revealedHints: a.ep.hints.flatMap((i) => (e.hints[i] ? [e.hints[i].text] : [])),
    },
    files: exportFiles(a.lesson, files, a.code, program),
    main: files.starter,
    ...(files.library?.length ? { readOnly: files.library } : {}),
    program,
    startedWith: 'RUN',
    results,
    machine: a.paused ?? end,
    trace: a.trace,
  };
}
