// Evaluating checks: assemble the learner's program, run it once, judge every check, and explain
// each result in words a learner can act on.
import type { AssembleResult } from '../assembler';
import { CYCLES_PER_FRAME } from '../emulator';
import { FIRST_VISIBLE_LINE, SCREEN_WIDTH, type SidState } from '../emulator/machine';
import {
  colourText,
  describeAddress,
  groupDigits,
  hex2,
  hex4,
  plural,
  rangeText,
  screenCodeText,
} from './format';
import { STUB_FILE, assembleProgram, emitsAt } from './program';
import type { ProgramRunner, RunRecord, State } from './runner';
import {
  FLAG_BITS,
  FLAG_NAMES,
  SID_WAVEFORMS,
  defaultMask,
  type CheckSpec,
  type Condition,
  type InputHold,
  type PictureCondition,
  type SidCondition,
  type SidWaveform,
  type SpriteCondition,
  type SpriteMovesCondition,
  type ValueSpan,
  type RunOptions,
  type ScriptedRun,
  type Timing,
} from './spec';

export type CheckStatus = 'pass' | 'fail' | 'skipped';

export interface CheckResult {
  id: string;
  title: string;
  kind: CheckSpec['kind'];
  status: CheckStatus;
  /** What the check requires, e.g. "$0400–$0427 == $51". Same as `describeCheck`. */
  expected: string;
  /** What happened, e.g. "39 of 40 cells correct; $D800 (row 0, column 0) is $0E (light blue), expected $01 (white)". */
  detail: string;
  /** T-070: the title of the scripted run the check belongs to; absent for the exercise's own. */
  run?: string;
}

export interface CheckReport {
  program: AssembleResult;
  /** Null when the program did not assemble (or had no code at the entry address). */
  run: RunRecord | null;
  results: CheckResult[];
  /** Every check passed. */
  passed: boolean;
  /** T-070: each scripted run and its record (null when the program did not assemble). */
  runs?: { id: string; title: string; record: RunRecord | null }[];
}

const MAX_LISTED = 3;

/** What a check requires, in the notation of the mockups. Shown next to the title. */
export function describeCheck(check: CheckSpec): string {
  switch (check.kind) {
    case 'assembles':
      return 'no assembler errors';
    case 'returns':
      return `within ${plural(check.frames, 'frame')}`;
    case 'cycles':
      return `at most ${groupDigits(check.max)} cycles`;
    case 'uses':
      return `uses ${check.instruction}`;
    case 'avoids':
      return `does not use ${check.instruction}`;
    case 'within':
      return `${describeCondition(check.condition)} within ${plural(check.frames, 'frame')}`;
    default:
      return check.when
        ? `${describeCondition(check)}, ${timingText(check.when)}`
        : describeCondition(check);
  }
}

function describeCondition(c: Condition): string {
  switch (c.kind) {
    case 'memory': {
      const text = (v: number, i: number) => valueText(c.range.start + i, v, c.mask);
      const value = Array.isArray(c.equals)
        ? c.equals.length <= 8
          ? c.equals.map(text).join(' ')
          : `${c.equals.slice(0, 8).map(text).join(' ')} …`
        : isColour(c.range.start, c.mask) && isColour(c.range.end, c.mask)
          ? colourText(c.equals)
          : hex2(c.equals);
      return `${rangeText(c.range.start, c.range.end)} == ${value}`;
    }
    case 'unchanged': {
      const except = c.except.length
        ? ` except ${c.except.map((r) => rangeText(r.start, r.end)).join(', ')}`
        : '';
      return `${rangeText(c.range.start, c.range.end)}${except} unchanged since start`;
    }
    case 'register':
      return `${c.register.toUpperCase()} == ${hex2(c.equals)}`;
    case 'flag':
      return `${c.flag.toUpperCase()} ${c.set ? 'set' : 'clear'}`;
    case 'text':
      return `${rangeText(c.at, c.at + c.codes.length - 1)} reads "${c.codes.map(screenCodeText).join('')}"`;
    case 'count': {
      const values = rangeText8(c.values);
      const bound =
        c.min !== undefined && c.max !== undefined
          ? c.min === c.max
            ? `exactly ${c.min}`
            : `${c.min} to ${c.max}`
          : c.min !== undefined
            ? `at least ${c.min}`
            : `at most ${c.max!}`;
      return `${bound} of ${rangeText(c.range.start, c.range.end)} hold ${values}`;
    }
    case 'ink':
      return `characters in ${rangeText(c.range.start, c.range.end)} are ${colourText(c.colour)}`;
    case 'change':
      return c.amount === 0
        ? `${hex4(c.address)} stays the same from the frame before`
        : `${hex4(c.address)} changes by ${c.amount > 0 ? '+' : ''}${c.amount} from the frame before`;
    case 'sprite':
    case 'sprite-moves':
      return describeSprite(c);
    case 'picture':
      return `the ${c.where} at raster line ${c.line} is ${colourText(c.colour)}`;
    case 'sid':
      return describeSid(c);
  }
}

/**
 * A byte value for a message about `addr`: `$0E (light blue)` for colour RAM and the VIC-II colour
 * registers ($D020–$D02E), whose low 4 bits are a colour (C64-Wiki, "Color RAM" and "VIC";
 * `defaultMask`), when the check compares those 4 bits; plain `$0E` everywhere else. (T-020)
 */
function valueText(addr: number, value: number, mask?: number): string {
  return isColour(addr, mask) ? colourText(value) : hex2(value);
}

function isColour(addr: number, mask = defaultMask(addr)): boolean {
  return defaultMask(addr) === 0x0f && mask === 0x0f;
}

/** `$01–$1A`, or `$20` for a single value. */
function rangeText8(r: { start: number; end: number }): string {
  return r.start === r.end ? hex2(r.start) : `${hex2(r.start)}–${hex2(r.end)}`;
}

/** Colour RAM ($D800–$DBE7) cell that holds the colour of a screen cell. */
const COLOUR_OF = 0xd800 - 0x0400;

/** `$D800 (row 0, column 0)`, or for a run of cells `$0428–$044F (row 1, columns 0–39)`. */
function where(start: number, end = start): string {
  const from = describeAddress(start);
  const to = describeAddress(end);
  if (!from || !to) return rangeText(start, end);
  if (start === end) return `${hex4(start)} (${from})`;
  const [fromRow, fromCol] = from.split(', ');
  const [toRow, toCol] = to.split(', ');
  const loc =
    fromRow === toRow
      ? `${fromRow}, columns ${fromCol!.slice(7)}–${toCol!.slice(7)}`
      : `${from} to ${to}`;
  return `${rangeText(start, end)} (${loc})`;
}

interface Diff {
  addr: number;
  /** expected / was */
  a: number;
  /** got / now */
  b: number;
}

/** Merge neighbouring cells with the same values into runs, and describe the first few. */
function describeDiffs(
  diffs: Diff[],
  one: (d: Diff, place: string, many: boolean) => string,
): string {
  const runs: { first: Diff; end: number }[] = [];
  for (const d of diffs) {
    const last = runs[runs.length - 1];
    if (last && last.end === d.addr - 1 && last.first.a === d.a && last.first.b === d.b)
      last.end = d.addr;
    else runs.push({ first: d, end: d.addr });
  }
  const shown = runs.slice(0, MAX_LISTED);
  const text = shown
    .map((r) => one(r.first, where(r.first.addr, r.end), r.end > r.first.addr))
    .join('; ');
  const rest = shown.reduce((n, r) => n - (r.end - r.first.addr + 1), diffs.length);
  return rest > 0 ? `${text}; and ${rest} more ${rest === 1 ? 'cell' : 'cells'}` : text;
}

/**
 * Evaluate a condition against a state. Returns null if it holds, else what is wrong. `previous` is
 * memory at the end of the frame before (for `change`; default: memory at the start).
 */
export function evaluateCondition(
  c: Condition,
  state: State,
  start: Uint8Array,
  previous: Uint8Array = start,
): string | null {
  switch (c.kind) {
    case 'memory': {
      const total = c.range.end - c.range.start + 1;
      const wrong: Diff[] = [];
      for (let i = 0; i < total; i++) {
        const addr = c.range.start + i;
        const mask = c.mask ?? defaultMask(addr);
        const want = (Array.isArray(c.equals) ? c.equals[i]! : c.equals) & mask;
        const got = state.memory[addr]! & mask;
        if (got !== want) wrong.push({ addr, a: want, b: got });
      }
      if (wrong.length === 0) return null;
      const listed = describeDiffs(
        wrong,
        (d, place, many) =>
          `${place} ${many ? 'are all' : 'is'} ${valueText(d.addr, d.b, c.mask)}, ` +
          `expected ${valueText(d.addr, d.a, c.mask)}`,
      );
      if (total === 1) return listed;
      return `${total - wrong.length} of ${total} cells correct; ${listed}`;
    }
    case 'unchanged': {
      const changed: Diff[] = [];
      for (let addr = c.range.start; addr <= c.range.end; addr++) {
        if (c.except.some((r) => addr >= r.start && addr <= r.end)) continue;
        const mask = c.mask ?? defaultMask(addr);
        const was = start[addr]! & mask;
        const now = state.memory[addr]! & mask;
        if (was !== now) changed.push({ addr, a: was, b: now });
      }
      if (changed.length === 0) return null;
      return describeDiffs(
        changed,
        (d, place) =>
          `${place} changed from ${valueText(d.addr, d.a, c.mask)} to ${valueText(d.addr, d.b, c.mask)}`,
      );
    }
    case 'register': {
      const got = state.cpu[c.register];
      return got === c.equals
        ? null
        : `${c.register.toUpperCase()} is ${hex2(got)}, expected ${hex2(c.equals)}`;
    }
    case 'flag': {
      const set = ((state.cpu.flags >> FLAG_BITS[c.flag]) & 1) === 1;
      return set === c.set
        ? null
        : `${FLAG_NAMES[c.flag]} is ${set ? 'set' : 'clear'}, expected ${c.set ? 'set' : 'clear'}`;
    }
    case 'text': {
      const got = Array.from(state.memory.subarray(c.at, c.at + c.codes.length));
      const wrong: Diff[] = [];
      got.forEach((b, i) => {
        if (b !== c.codes[i]) wrong.push({ addr: c.at + i, a: c.codes[i]!, b });
      });
      if (wrong.length === 0) return null;
      const end = c.at + c.codes.length - 1;
      const reads = `${where(c.at, end)} reads "${got.map(screenCodeText).join('')}", expected "${c.codes.map(screenCodeText).join('')}"`;
      const listed = describeDiffs(
        wrong,
        (d, place, many) =>
          `${place} ${many ? 'are all' : 'is'} ${hex2(d.b)}, expected ${hex2(d.a)}`,
      );
      return `${reads}; ${listed}`;
    }
    case 'count': {
      let n = 0;
      for (let addr = c.range.start; addr <= c.range.end; addr++) {
        const v = state.memory[addr]! & (c.mask ?? defaultMask(addr));
        if (v >= c.values.start && v <= c.values.end) n++;
      }
      if ((c.min === undefined || n >= c.min) && (c.max === undefined || n <= c.max)) return null;
      const want = c.min !== undefined && n < c.min ? `at least ${c.min}` : `at most ${c.max ?? 0}`;
      return `${where(c.range.start, c.range.end)}: ${n} ${n === 1 ? 'cell holds' : 'cells hold'} ${rangeText8(c.values)}, expected ${want}`;
    }
    case 'ink': {
      const wrong: Diff[] = [];
      let characters = 0;
      for (let addr = c.range.start; addr <= c.range.end; addr++) {
        if (state.memory[addr] === c.blank) continue;
        characters++;
        const colour = state.memory[addr + COLOUR_OF]! & 0x0f;
        if (colour !== c.colour) wrong.push({ addr, a: c.colour, b: colour });
      }
      if (wrong.length === 0) return null;
      const listed = describeDiffs(
        wrong,
        (d, place, many) =>
          `${place} ${many ? 'are' : 'is'} ${colourText(d.b)}, expected ${colourText(d.a)}`,
      );
      return `${wrong.length} of ${plural(characters, 'character')} ${wrong.length === 1 ? 'has' : 'have'} the wrong colour; ${listed}`;
    }
    case 'change': {
      const mask = c.mask ?? defaultMask(c.address);
      const was = previous[c.address]!;
      const now = state.memory[c.address]!;
      const want = (was + c.amount) & 0xff;
      if ((now & mask) === (want & mask)) return null;
      const v = (x: number) => valueText(c.address, x & mask, c.mask);
      return `${hex4(c.address)} went from ${v(was)} to ${v(now)}, expected ${v(want)}`;
    }
    case 'sprite':
    case 'sprite-moves':
      return evaluateSprite(c, state.memory, previous);
    case 'picture':
      return evaluatePicture(c, state.picture);
    case 'sid':
      return evaluateSid(c, state.sid);
  }
}

/** `$081A (row.asm line 9)`, or `$E5CD, outside your program`. */
export function describePc(program: AssembleResult, pc: number): string {
  const loc = program.addressToLine.get(pc);
  if (loc && loc.file !== STUB_FILE) return `${hex4(pc)} (${loc.file} line ${loc.line})`;
  return `${hex4(pc)}, outside your program`;
}

function frames(cycles: number): string {
  const f = cycles / CYCLES_PER_FRAME;
  return f < 10 ? `${f.toFixed(2)} frames` : plural(Math.round(f), 'frame');
}

/** Why the run did not end normally, or null. Added to failing state checks as context. */
function runProblem(program: AssembleResult, run: RunRecord, options: RunOptions): string | null {
  switch (run.outcome) {
    case 'timeout':
      return `the program was still running after ${plural(options.frames, 'frame')}, at ${describePc(program, run.end.cpu.pc)}`;
    case 'jam':
      return `the CPU crashed on a JAM opcode near ${describePc(program, run.end.cpu.pc)}`;
    case 'not-started':
      return `BASIC never reached ${hex4(options.entry)}, so the program did not start`;
    default:
      return null;
  }
}

/** Lines of the learner's files that use `mnemonic`, by file, in assembly order (T-100). */
function sourceLines(
  program: AssembleResult,
  learner: readonly string[],
  mnemonic: string,
): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const l of program.listing) {
    if (l.mnemonic !== mnemonic || !learner.includes(l.file)) continue;
    const lines = out.get(l.file) ?? [];
    if (!lines.includes(l.line)) lines.push(l.line);
    out.set(l.file, lines);
  }
  return out;
}

function linesText(lines: number[]): string {
  if (lines.length === 1) return `line ${lines[0]}`;
  return `lines ${lines.slice(0, -1).join(', ')} and ${lines[lines.length - 1]}`;
}

/**
 * "line 6", or with several learner files "fill.asm line 4 and rows.asm lines 2 and 5"; the
 * second value is the number of lines.
 */
function placesText(found: Map<string, number[]>, nameFiles: boolean): [string, number] {
  const parts = [...found].map(([file, lines]) =>
    nameFiles ? `${file} ${linesText(lines)}` : linesText(lines),
  );
  const count = [...found.values()].reduce((n, l) => n + l.length, 0);
  const text =
    parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
  return [text, count];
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
  return bytes ? `${plural(bytes, 'byte')} at ${hex4(first)}` : 'no bytes';
}

function assemblesDetail(program: AssembleResult, entry: number): string | null {
  const errors = program.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length) {
    const e = errors[0]!;
    const first = `${e.file} line ${e.line}: ${e.message}`;
    return errors.length === 1 ? first : `${errors.length} errors. First: ${first}`;
  }
  if (!emitsAt(program, entry)) {
    return `nothing is assembled at ${hex4(entry)}, where RUN starts the program; begin your code with * = ${hex4(entry).toLowerCase()}`;
  }
  return null;
}

/**
 * Assemble `main` from `files`, run it on `runner` as `options` say, and evaluate `checks`. Then
 * run it once more for each scripted run (T-070) and evaluate that run's checks; their results
 * follow the exercise's own, each with the run's title. Deterministic: the same files always give
 * the same report. `learner` names the learner's own files, which `uses` and `avoids` look at
 * (T-100); by default the entry file alone.
 */
export function runChecks(
  runner: ProgramRunner,
  files: Record<string, string>,
  main: string,
  checks: readonly CheckSpec[],
  options: RunOptions,
  runs: readonly ScriptedRun[] = [],
  learner: readonly string[] = [main],
): CheckReport {
  const program = assembleProgram(files, main, options.entry);
  const assembleProblem = assemblesDetail(program, options.entry);
  const ctx = { runner, program, learner, assembleProblem };
  // With scripted runs, the plain run only happens if one of the exercise's own checks needs it.
  const plainRun = runs.length === 0 || checks.some((c) => !STATIC_KINDS.has(c.kind));
  const own = judgeRun(ctx, checks, options, [], plainRun);
  const scripted = runs.map((r) => ({ r, out: judgeRun(ctx, r.checks, r.options, r.input, true) }));
  const results = [
    ...own.results,
    ...scripted.flatMap(({ r, out }) => out.results.map((x) => ({ ...x, run: r.title }))),
  ];
  // The run whose end state the report shows: the plain run, else the first failing scripted run.
  const shown =
    own.run ??
    scripted.find(({ out }) => out.results.some((x) => x.status !== 'pass'))?.out.run ??
    scripted[0]?.out.run ??
    null;
  return {
    program,
    run: shown,
    results,
    passed: results.every((x) => x.status === 'pass'),
    ...(runs.length
      ? { runs: scripted.map(({ r, out }) => ({ id: r.id, title: r.title, record: out.run })) }
      : {}),
  };
}

/** Check kinds judged without running the program. */
const STATIC_KINDS = new Set<CheckSpec['kind']>(['assembles', 'uses', 'avoids']);

interface JudgeContext {
  runner: ProgramRunner;
  program: AssembleResult;
  learner: readonly string[];
  assembleProblem: string | null;
}

/** T-070: how far a check with `when` got while the run was sampled frame by frame. */
interface TimedProgress {
  /** No more frames are needed. */
  done: boolean;
  /** Passed, at the end of this frame (`every`: the last frame of the range). */
  pass?: number;
  /** Failed at the end of this frame (`after`, `every`). */
  fail?: { frame: number; problem: string };
  /** `by`: what was wrong at the last frame looked at. */
  last?: { frame: number; problem: string };
  /** `every`: frames looked at so far. */
  seen: number;
}

function timingText(t: Timing): string {
  if (t.at === 'after') return `at the end of frame ${t.frame}`;
  const span = t.from === t.to ? `frame ${t.from}` : `frame ${t.from}–${t.to}`;
  return t.at === 'every' ? `at the end of every ${span}` : `at the end of some ${span}`;
}

function sampleTimed(
  c: CheckSpec & { when: Timing },
  p: TimedProgress,
  frame: number,
  problem: () => string | null,
): void {
  const t = c.when;
  if (p.done) return;
  if (t.at === 'after') {
    if (frame !== t.frame) return;
    const bad = problem();
    p.done = true;
    if (bad === null) p.pass = frame;
    else p.fail = { frame, problem: bad };
    return;
  }
  if (frame < t.from || frame > t.to) return;
  const bad = problem();
  if (t.at === 'every') {
    if (bad !== null) {
      p.fail = { frame, problem: bad };
      p.done = true;
      return;
    }
    p.seen++;
  } else if (bad === null) {
    p.pass = frame;
    p.done = true;
    return;
  } else p.last = { frame, problem: bad };
  if (frame === t.to) {
    p.done = true;
    if (t.at === 'every') p.pass = frame;
  }
}

/** Run the program once (unless `doRun` is false) with `input`, and judge `checks` on that run. */
function judgeRun(
  { runner, program, learner, assembleProblem }: JudgeContext,
  checks: readonly CheckSpec[],
  options: RunOptions,
  input: readonly InputHold[],
  doRun: boolean,
): { run: RunRecord | null; results: CheckResult[] } {
  // within: sample per frame until the condition holds.
  const withinFirst = new Map<string, number>();
  const withinLast = new Map<string, string>();
  const withins = checks.filter((c) => c.kind === 'within');
  // checks at a frame (T-070): sample every frame until each is decided.
  const timed = checks.filter((c): c is CheckSpec & { when: Timing } => c.when !== undefined);
  const progress = new Map<string, TimedProgress>(
    timed.map((c) => [c.id, { done: false, seen: 0 }]),
  );
  let previous: Uint8Array | null = null;
  let lastSampled = 0;
  let run: RunRecord | null = null;
  if (doRun && !assembleProblem && program.prg) {
    const picture = checks.some(
      (c) => c.kind === 'picture' || (c.kind === 'within' && c.condition.kind === 'picture'),
    );
    run = runner.run(program.prg, options, {
      ...(input.length ? { input } : {}),
      ...(picture ? { picture } : {}),
      sample:
        withins.length === 0 && timed.length === 0
          ? undefined
          : (frame, getState, start) => {
              const state = getState();
              let open = 0;
              for (const c of withins) {
                if (withinFirst.has(c.id) || frame > c.frames) continue;
                const problem = evaluateCondition(c.condition, state, start);
                if (problem === null) withinFirst.set(c.id, frame);
                else {
                  withinLast.set(c.id, problem);
                  open++;
                }
              }
              if (Number.isInteger(frame) && frame > lastSampled) {
                lastSampled = frame;
                const before = previous ?? start;
                for (const c of timed) {
                  sampleTimed(c, progress.get(c.id)!, frame, () =>
                    evaluateCondition(c as Condition, state, start, before),
                  );
                }
                previous = state.memory;
              }
              for (const p of progress.values()) if (!p.done) open++;
              return open === 0;
            },
    });
  }

  const results = checks.map((check): CheckResult => {
    const r = (status: CheckStatus, detail: string): CheckResult => ({
      id: check.id,
      title: check.title,
      kind: check.kind,
      status,
      expected: describeCheck(check),
      detail,
    });
    if (check.kind === 'assembles') {
      return assembleProblem ? r('fail', assembleProblem) : r('pass', sizeText(program));
    }
    if (assembleProblem) return r('skipped', 'needs a program that assembles');
    if (check.kind === 'uses' || check.kind === 'avoids') {
      const found = sourceLines(program, learner, check.instruction);
      const [places, count] = placesText(found, learner.length > 1);
      if (check.kind === 'uses') {
        return found.size
          ? r('pass', `${places}: ${check.instruction}`)
          : r('fail', `your program never uses ${check.instruction}`);
      }
      return found.size
        ? r('fail', `${places} ${count === 1 ? 'uses' : 'use'} ${check.instruction}`)
        : r('pass', `no ${check.instruction} in your program`);
    }
    if (!run || !run.start) {
      return r('skipped', run ? runProblem(program, run, options)! : 'the program did not run');
    }
    const start = run.start;
    const problem = runProblem(program, run, options);
    switch (check.kind) {
      case 'returns': {
        if (run.outcome === 'returned') {
          return run.cycles <= check.frames * CYCLES_PER_FRAME
            ? r('pass', `returned after ${groupDigits(run.cycles)} cycles`)
            : r(
                'fail',
                `returned after ${frames(run.cycles)} (${groupDigits(run.cycles)} cycles), later than ${plural(check.frames, 'frame')}`,
              );
        }
        return r('fail', problem ?? `did not return to BASIC`);
      }
      case 'cycles': {
        if (run.outcome !== 'returned') {
          return r('fail', `${problem ?? 'did not return to BASIC'}, so it has no cycle count`);
        }
        return run.cycles <= check.max
          ? r('pass', `took ${groupDigits(run.cycles)} cycles`)
          : r(
              'fail',
              `took ${groupDigits(run.cycles)} cycles, ${groupDigits(run.cycles - check.max)} over the budget of ${groupDigits(check.max)}`,
            );
      }
      case 'within': {
        const first = withinFirst.get(check.id);
        if (first !== undefined) {
          return r(
            'pass',
            Number.isInteger(first) ? `true after frame ${first}` : 'true when the program ended',
          );
        }
        const last = withinLast.get(check.id) ?? 'never sampled';
        const context = problem ? ` (${problem})` : '';
        return r(
          'fail',
          `not true at any frame up to frame ${check.frames}; last seen: ${last}${context}`,
        );
      }
      default: {
        if (check.when) return timedResult(check.when, progress.get(check.id)!, run, problem, r);
        const bad = evaluateCondition(check, run.end, start);
        if (bad === null) return r('pass', describeCondition(check));
        return r('fail', problem ? `${bad} (${problem})` : bad);
      }
    }
  });
  return { run, results };
}

/** The result of a check with `when`, from what sampling found. */
function timedResult(
  t: Timing,
  p: TimedProgress,
  run: RunRecord,
  problem: string | null,
  r: (status: CheckStatus, detail: string) => CheckResult,
): CheckResult {
  if (p.pass !== undefined) {
    if (t.at === 'every' && t.from !== t.to) {
      return r('pass', `true at the end of every frame from ${t.from} to ${t.to}`);
    }
    return r('pass', `true at the end of frame ${p.pass}`);
  }
  const context = problem ? ` (${problem})` : '';
  if (p.fail) return r('fail', `at the end of frame ${p.fail.frame}: ${p.fail.problem}${context}`);
  if (t.at === 'by' && p.done && p.last) {
    const span = t.from === 1 ? `up to frame ${t.to}` : `from ${t.from} to ${t.to}`;
    return r(
      'fail',
      `not true at the end of any frame ${span}; at the end of frame ${p.last.frame}: ${p.last.problem}${context}`,
    );
  }
  // The run ended before the frames the check needs.
  const need = t.at === 'after' ? t.frame : t.at === 'every' ? t.from + p.seen : t.to;
  const why =
    problem ??
    (run.outcome === 'returned'
      ? `the program returned to BASIC after ${frames(run.cycles)}`
      : `the run ended after ${frames(run.cycles)}`);
  return r('fail', `the run ended before frame ${need}: ${why}`);
}

// ---------------------------------------------------------------------------------------------
// T-083: sprite checks (docs/lesson-format.md, "Sprite checks"). The registers are described in
// spec.ts and checked against the emulator in src/course/facts-module-6.test.ts.

/** What the VIC-II registers say about sprite `n`, read from memory as the CPU sees it. */
export interface SpriteState {
  on: boolean;
  /** 9-bit X: $D000 + 2n, plus 256 when bit n of $D010 is set. */
  x: number;
  y: number;
  colour: number;
  pointer: number;
  /** pointer x 64 in the VIC-II's bank. */
  data: number;
}

export function spriteState(memory: Uint8Array, n: number): SpriteState {
  const bit = 1 << n;
  // The VIC-II's 16 KB bank: 3 minus the low 2 bits of CIA 2 port A ($DD00); the screen is at
  // $D018 bits 4-7 x 1 KB in it, and the pointers are its last 8 bytes ($3F8 on).
  const bank = (3 - (memory[0xdd00]! & 3)) * 0x4000;
  const screen = bank + (memory[0xd018]! >> 4) * 0x400;
  const pointer = memory[screen + 0x3f8 + n]!;
  return {
    on: (memory[0xd015]! & bit) !== 0,
    x: memory[0xd000 + 2 * n]! + (memory[0xd010]! & bit ? 256 : 0),
    y: memory[0xd001 + 2 * n]!,
    colour: memory[0xd027 + n]! & 0x0f,
    pointer,
    data: bank + pointer * 64,
  };
}

/** `172`, or `32 to 328` for a range. */
function spanText(s: ValueSpan): string {
  return s.min === s.max ? `${s.min}` : `${s.min} to ${s.max}`;
}

const inSpan = (v: number, s: ValueSpan) => v >= s.min && v <= s.max;

function describeSprite(c: SpriteCondition | SpriteMovesCondition): string {
  if (c.kind === 'sprite-moves') {
    const d = (n: number) => (n > 0 ? `+${n}` : `${n}`);
    return `sprite ${c.sprite} moves by X ${d(c.dx)}, Y ${d(c.dy)} from the frame before`;
  }
  const parts: string[] = [];
  if (c.on !== undefined) parts.push(c.on ? 'on' : 'off');
  if (c.x) parts.push(`X ${spanText(c.x)}`);
  if (c.y) parts.push(`Y ${spanText(c.y)}`);
  if (c.colour !== undefined) parts.push(`colour ${colourText(c.colour)}`);
  if (c.pointer !== undefined) parts.push(`pointer ${hex2(c.pointer)}`);
  if (c.data !== undefined) parts.push(`data at ${hex4(c.data)}`);
  return `sprite ${c.sprite}: ${parts.join(', ')}`;
}

/**
 * What is wrong with sprite `c.sprite`, in words a beginner can act on ("sprite 0 is at X 300,
 * expected 280"), or null. `previous`: memory at the end of the frame before (`sprite-moves`).
 */
function evaluateSprite(
  c: SpriteCondition | SpriteMovesCondition,
  memory: Uint8Array,
  previous: Uint8Array,
): string | null {
  const n = c.sprite;
  const now = spriteState(memory, n);
  if (c.kind === 'sprite-moves') {
    const was = spriteState(previous, n);
    const want = { x: was.x + c.dx, y: (was.y + c.dy) & 0xff };
    if (now.x === want.x && now.y === want.y) return null;
    return `sprite ${n} went from X ${was.x}, Y ${was.y} to X ${now.x}, Y ${now.y}, expected X ${want.x}, Y ${want.y}`;
  }
  const wrong: string[] = [];
  if (c.on !== undefined && now.on !== c.on) {
    wrong.push(
      `sprite ${n} is ${now.on ? 'on' : 'off'}, expected ${c.on ? 'on' : 'off'} (bit ${n} of $D015)`,
    );
  }
  const badX = c.x && !inSpan(now.x, c.x);
  const badY = c.y && !inSpan(now.y, c.y);
  if (badX || badY) {
    const at = [c.x ? `X ${now.x}` : '', c.y ? `Y ${now.y}` : ''].filter(Boolean);
    const want = [badX ? `X ${spanText(c.x!)}` : '', badY ? `Y ${spanText(c.y!)}` : ''].filter(
      Boolean,
    );
    wrong.push(`sprite ${n} is at ${at.join(', ')}, expected ${want.join(' and ')}`);
  }
  if (c.colour !== undefined && now.colour !== c.colour) {
    wrong.push(
      `sprite ${n}'s colour (${hex4(0xd027 + n)}) is ${colourText(now.colour)}, expected ${colourText(c.colour)}`,
    );
  }
  if (c.pointer !== undefined && now.pointer !== c.pointer) {
    wrong.push(`sprite ${n}'s pointer is ${hex2(now.pointer)}, expected ${hex2(c.pointer)}`);
  }
  if (c.data !== undefined && now.data !== c.data) {
    wrong.push(
      `sprite ${n}'s data is at ${hex4(now.data)} (pointer ${hex2(now.pointer)}), expected ${hex4(c.data)} (pointer ${hex2((c.data & 0x3fff) / 64)})`,
    );
  }
  return wrong.length ? wrong.join('; ') : null;
}

// ---------------------------------------------------------------------------------------------
// T-085: picture checks (docs/lesson-format.md, "Picture checks"). The picture's geometry is
// measured in picture.test.ts: the display window's 320 columns start at picture column
// WINDOW_LEFT, and picture row 0 is raster line FIRST_VISIBLE_LINE.

/** The first picture column of the display window (40 columns; the border is left of it). */
export const WINDOW_LEFT = 32;
const WINDOW_WIDTH = 320;

/** The colours of raster line `line` of the picture: its side borders and the screen between. */
export function pictureLine(picture: Uint8Array, line: number) {
  const row = picture.subarray(
    (line - FIRST_VISIBLE_LINE) * SCREEN_WIDTH,
    (line - FIRST_VISIBLE_LINE + 1) * SCREEN_WIDTH,
  );
  const tally = (from: number, to: number) => {
    const n = new Array<number>(16).fill(0);
    for (let x = from; x < to; x++) n[row[x]! & 15]!++;
    return n;
  };
  const sides = [...row.subarray(0, WINDOW_LEFT), ...row.subarray(WINDOW_LEFT + WINDOW_WIDTH)];
  const screen = tally(WINDOW_LEFT, WINDOW_LEFT + WINDOW_WIDTH);
  return {
    /** The border's colours on this line, in the order met: one colour when the line is whole. */
    border: [...new Set(sides.map((c) => c & 15))],
    /** The most common colour between the borders: the background when the line is mostly empty. */
    screen: screen.indexOf(Math.max(...screen)),
  };
}

function evaluatePicture(c: PictureCondition, picture: Uint8Array | undefined): string | null {
  if (!picture) return 'the picture was not recorded for this check';
  const l = pictureLine(picture, c.line);
  if (c.where === 'screen') {
    return l.screen === c.colour
      ? null
      : `at raster line ${c.line} the screen is ${colourText(l.screen)}, expected ${colourText(c.colour)}`;
  }
  if (l.border.length === 1 && l.border[0] === c.colour) return null;
  if (l.border.length === 1) {
    return `at raster line ${c.line} the border is ${colourText(l.border[0]!)}, expected ${colourText(c.colour)}`;
  }
  return `at raster line ${c.line} the border changes colour (${l.border.map(colourText).join(', then ')}), expected ${colourText(c.colour)} all along the line`;
}

// ---------------------------------------------------------------------------------------------
// T-087: SID checks (docs/lesson-format.md, "SID checks"). Register layout: three voices of 7
// registers from $D400 (frequency low, high; pulse width low, high (4 bits); control; attack and
// decay; sustain and release), then the filter's and $D418, whose low 4 bits are the volume
// ("Mapping the Commodore 64", 54272-54296; measured in sid.test.ts).

const WAVE_BITS: Record<SidWaveform, number> = {
  triangle: 0x10,
  sawtooth: 0x20,
  pulse: 0x40,
  noise: 0x80,
};

/** One voice's registers as last written, and its envelope level. */
export function sidVoice(sid: SidState, voice: number) {
  const r = sid.regs.subarray((voice - 1) * 7, voice * 7);
  const control = r[4]!;
  const waves = SID_WAVEFORMS.filter((w) => control & WAVE_BITS[w]);
  return {
    frequency: r[0]! | (r[1]! << 8),
    pulse: r[2]! | ((r[3]! & 0x0f) << 8),
    control,
    waveform: waves.length === 0 ? 'none' : waves.join(' and '),
    gate: (control & 1) !== 0,
    attack: r[5]! >> 4,
    decay: r[5]! & 15,
    sustain: r[6]! >> 4,
    release: r[6]! & 15,
    level: sid.envelope[voice - 1]!,
  };
}

function describeSid(c: SidCondition): string {
  const parts: string[] = [];
  if (c.frequency) parts.push(`frequency ${spanText(c.frequency)}`);
  if (c.pulse) parts.push(`pulse width ${spanText(c.pulse)}`);
  if (c.waveform !== undefined) parts.push(`waveform ${c.waveform}`);
  if (c.gate !== undefined) parts.push(`gate ${c.gate ? 'on' : 'off'}`);
  for (const k of ['attack', 'decay', 'sustain', 'release'] as const) {
    if (c[k] !== undefined) parts.push(`${k} ${c[k]}`);
  }
  if (c.sounding !== undefined) parts.push(c.sounding ? 'sounding' : 'silent');
  const voice = parts.length ? `voice ${c.voice}: ${parts.join(', ')}` : '';
  const volume = c.volume !== undefined ? `volume ${c.volume}` : '';
  return [voice, volume].filter(Boolean).join('; ');
}

/** What is wrong with the SID's state, in words a beginner can act on, or null. */
function evaluateSid(c: SidCondition, sid: SidState | undefined): string | null {
  if (!sid) return 'the SID was not recorded for this check';
  const wrong: string[] = [];
  if (c.volume !== undefined) {
    const volume = sid.regs[0x18]! & 15;
    if (volume !== c.volume) wrong.push(`the volume ($D418) is ${volume}, expected ${c.volume}`);
  }
  if (c.voice !== undefined) {
    const v = sidVoice(sid, c.voice);
    const base = 0xd400 + (c.voice - 1) * 7;
    const reg = (n: number) => hex4(base + n);
    const who = `voice ${c.voice}`;
    const outside = (span: ValueSpan, value: number) => value < span.min || value > span.max;
    if (c.frequency && outside(c.frequency, v.frequency)) {
      wrong.push(
        `${who}'s frequency (${reg(0)}, ${reg(1)}) is ${v.frequency}, expected ${spanText(c.frequency)}`,
      );
    }
    if (c.pulse && outside(c.pulse, v.pulse)) {
      wrong.push(
        `${who}'s pulse width (${reg(2)}, ${reg(3)}) is ${v.pulse}, expected ${spanText(c.pulse)}`,
      );
    }
    if (c.waveform !== undefined && v.waveform !== c.waveform) {
      wrong.push(`${who}'s waveform (${reg(4)}) is ${v.waveform}, expected ${c.waveform}`);
    }
    if (c.gate !== undefined && v.gate !== c.gate) {
      wrong.push(
        `${who}'s gate (bit 0 of ${reg(4)}) is ${v.gate ? 'on' : 'off'}, expected ${c.gate ? 'on' : 'off'}`,
      );
    }
    for (const k of ['attack', 'decay', 'sustain', 'release'] as const) {
      const want = c[k];
      if (want !== undefined && v[k] !== want) {
        const where = k === 'attack' || k === 'decay' ? reg(5) : reg(6);
        const half = k === 'attack' || k === 'sustain' ? 'upper' : 'lower';
        wrong.push(`${who}'s ${k} (the ${half} 4 bits of ${where}) is ${v[k]}, expected ${want}`);
      }
    }
    if (c.sounding !== undefined && v.level > 0 !== c.sounding) {
      wrong.push(
        c.sounding
          ? `${who} is silent (its envelope is at 0), expected it to sound`
          : `${who} still sounds (its envelope is at ${v.level}), expected silence`,
      );
    }
  }
  return wrong.length ? wrong.join('; ') : null;
}
