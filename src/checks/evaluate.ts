// Evaluating checks: assemble the learner's program, run it once, judge every check, and explain
// each result in words a learner can act on.
import type { AssembleResult } from '../assembler';
import { CYCLES_PER_FRAME } from '../emulator';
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
  defaultMask,
  type CheckSpec,
  type Condition,
  type RunOptions,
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
}

export interface CheckReport {
  program: AssembleResult;
  /** Null when the program did not assemble (or had no code at the entry address). */
  run: RunRecord | null;
  results: CheckResult[];
  /** Every check passed. */
  passed: boolean;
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
      return describeCondition(check);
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

/** Evaluate a condition against a state. Returns null if it holds, else what is wrong. */
export function evaluateCondition(c: Condition, state: State, start: Uint8Array): string | null {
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

function sourceLines(program: AssembleResult, main: string, mnemonic: string): number[] {
  return program.listing
    .filter((l) => l.file === main && l.mnemonic === mnemonic)
    .map((l) => l.line);
}

function linesText(lines: number[]): string {
  if (lines.length === 1) return `line ${lines[0]}`;
  return `lines ${lines.slice(0, -1).join(', ')} and ${lines[lines.length - 1]}`;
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
 * Assemble `main` from `files`, run it on `runner` as `options` say, and evaluate `checks`.
 * Deterministic: the same files always give the same report.
 */
export function runChecks(
  runner: ProgramRunner,
  files: Record<string, string>,
  main: string,
  checks: readonly CheckSpec[],
  options: RunOptions,
): CheckReport {
  const program = assembleProgram(files, main, options.entry);
  const assembleProblem = assemblesDetail(program, options.entry);

  // within: sample per frame until the condition holds.
  const withinFirst = new Map<string, number>();
  const withinLast = new Map<string, string>();
  const withins = checks.filter((c) => c.kind === 'within');
  let run: RunRecord | null = null;
  if (!assembleProblem && program.prg) {
    run = runner.run(program.prg, options, {
      sample:
        withins.length === 0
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
      const lines = sourceLines(program, main, check.instruction);
      if (check.kind === 'uses') {
        return lines.length
          ? r('pass', `${linesText(lines)}: ${check.instruction}`)
          : r('fail', `your program never uses ${check.instruction}`);
      }
      return lines.length
        ? r(
            'fail',
            `${linesText(lines)} ${lines.length === 1 ? 'uses' : 'use'} ${check.instruction}`,
          )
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
        const bad = evaluateCondition(check, run.end, start);
        if (bad === null) return r('pass', describeCondition(check));
        return r('fail', problem ? `${bad} (${problem})` : bad);
      }
    }
  });

  return { program, run, results, passed: results.every((x) => x.status === 'pass') };
}
