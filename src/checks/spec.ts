// Check specifications: the types, and parsing them from lesson data (YAML) with strict validation.
// The meaning of each kind is documented in docs/lesson-format.md.
import { MNEMONICS, type Mnemonic } from '../assembler';
import { encodeChar } from '../assembler/encoding';
import { SCREEN_END, SCREEN_START, parseNumber } from './format';
import {
  suggest,
  Issues,
  describe,
  int,
  join,
  list,
  oneOf,
  record,
  str,
  bool,
  isRecord,
} from './schema';

export type Register = 'a' | 'x' | 'y' | 'sp';
export const REGISTERS: readonly Register[] = ['a', 'x', 'y', 'sp'];

/** Status-register flags, with their bit in P (NV-BDIZC). */
export type Flag = 'n' | 'v' | 'd' | 'i' | 'z' | 'c';
export const FLAG_BITS: Record<Flag, number> = { n: 7, v: 6, d: 3, i: 2, z: 1, c: 0 };
export const FLAG_NAMES: Record<Flag, string> = {
  n: 'Negative flag (N)',
  v: 'Overflow flag (V)',
  d: 'Decimal flag (D)',
  i: 'Interrupt-disable flag (I)',
  z: 'Zero flag (Z)',
  c: 'Carry flag (C)',
};

/** An inclusive address range. */
export interface Range {
  start: number;
  end: number;
}

/** A condition on machine state, evaluated at the end of the run (or per frame inside `within`). */
export type Condition =
  | { kind: 'memory'; range: Range; equals: number | number[]; mask?: number }
  | { kind: 'unchanged'; range: Range; except: Range[]; mask?: number }
  | { kind: 'register'; register: Register; equals: number }
  | { kind: 'flag'; flag: Flag; set: boolean }
  /** Screen memory from `at` holds `text` (screen codes, as `.enc "screen"` encodes it). */
  | { kind: 'text'; at: number; text: string; codes: number[] }
  /** Between `min` and `max` bytes in `range` hold a value in `values` (after `mask`). */
  | { kind: 'count'; range: Range; values: Range; min?: number; max?: number; mask?: number }
  /** Every cell of screen memory in `range` that does not hold `blank` has colour `colour`. */
  | { kind: 'ink'; range: Range; colour: number; blank: number };

export type CheckBody =
  | Condition
  | { kind: 'assembles' }
  | { kind: 'returns'; frames: number }
  | { kind: 'cycles'; max: number }
  | { kind: 'uses'; instruction: Mnemonic }
  | { kind: 'avoids'; instruction: Mnemonic }
  | { kind: 'within'; frames: number; condition: Condition };

export type CheckSpec = CheckBody & {
  /** Stable id, unique in its exercise; hints refer to it. */
  id: string;
  /** What the learner sees in the check list, e.g. "Top row is filled with ●". */
  title: string;
};

export type CheckKind = CheckBody['kind'];
export const CHECK_KINDS: readonly CheckKind[] = [
  'assembles',
  'memory',
  'unchanged',
  'register',
  'flag',
  'returns',
  'cycles',
  'uses',
  'avoids',
  'within',
  'text',
  'count',
  'ink',
];
const CONDITION_KINDS = [
  'memory',
  'unchanged',
  'register',
  'flag',
  'text',
  'count',
  'ink',
] as const;

/** How a program is run for its checks. See docs/lesson-format.md, "How a program is run". */
export interface RunOptions {
  /** Address the BASIC stub's SYS jumps to. Default $0810. */
  entry: number;
  /** How long the program may run, counted from its first instruction. Default 50 (one second). */
  frames: number;
  /** 'return' (default): stop when the program returns to BASIC. 'frames': always run all frames. */
  stop: 'return' | 'frames';
}
export const DEFAULT_RUN: RunOptions = { entry: 0x0810, frames: 50, stop: 'return' };
export const MAX_FRAMES = 500;

/**
 * Colour registers and colour RAM only store 4 bits. The VIC-II returns 1s in its unused register
 * bits (C. Bauer, "The MOS 6567/6569 video controller (VIC-II)", section 3.2; the emulator reads
 * $D020 as $FE after boot) and colour RAM is 4 bits wide ("Mapping the Commodore 64", 55296-56319),
 * so checks compare only the low nibble there unless a lesson gives its own mask.
 */
export function defaultMask(addr: number): number {
  if (addr >= 0xd800 && addr <= 0xdbff) return 0x0f;
  if (addr >= 0xd020 && addr <= 0xd02e) return 0x0f;
  return 0xff;
}

export function parseRange(v: unknown, path: string, issues: Issues): Range | null {
  if (v === undefined) {
    issues.add(path, 'missing');
    return null;
  }
  if (typeof v === 'string' && /[-–]/.test(v)) {
    const parts = v.split(/[-–]/).map((p) => parseNumber(p));
    const [start, end] = parts;
    if (parts.length !== 2 || start == null || end == null) {
      issues.add(path, `expected a range like "$0400-$0427", got ${describe(v)}`);
      return null;
    }
    if (start > end || end > 0xffff) {
      issues.add(path, `range ${v} must go upwards and stay within $0000-$FFFF`);
      return null;
    }
    return { start, end };
  }
  const a = parseNumber(v);
  if (a === null || a > 0xffff) {
    issues.add(
      path,
      `expected an address ("$d020") or a range ("$0400-$0427"), got ${describe(v)}`,
    );
    return null;
  }
  return { start: a, end: a };
}

function byte(v: unknown, path: string, issues: Issues): number | null {
  return int(v, path, issues, 0, 255);
}

function mnemonic(v: unknown, path: string, issues: Issues): Mnemonic | null {
  const s = typeof v === 'string' ? v.toLowerCase() : null;
  if (s !== null && MNEMONICS.includes(s)) return s as Mnemonic;
  const hint = s !== null ? suggest(s, MNEMONICS) : '';
  issues.add(path, `expected an instruction name such as dex, got ${describe(v)}${hint}`);
  return null;
}

function parseCondition(
  v: Record<string, unknown>,
  kind: Condition['kind'],
  path: string,
  issues: Issues,
  extraKeys: readonly string[],
): Condition | null {
  const keysFor: Record<Condition['kind'], { required: string[]; optional?: string[] }> = {
    memory: { required: ['range', 'equals'], optional: ['mask'] },
    unchanged: { required: ['range'], optional: ['except', 'mask'] },
    register: { required: ['register', 'equals'] },
    flag: { required: ['flag', 'set'] },
    text: { required: ['at', 'equals'] },
    count: { required: ['range', 'values'], optional: ['min', 'max', 'mask'] },
    ink: { required: ['range', 'equals'], optional: ['blank'] },
  };
  const keys = keysFor[kind];
  record(v, path, issues, {
    required: ['kind', ...keys.required],
    optional: [...(keys.optional ?? []), ...extraKeys],
  });
  const before = issues.list.length;
  const mask = v.mask === undefined ? undefined : byte(v.mask, join(path, 'mask'), issues);
  switch (kind) {
    case 'memory': {
      const range = parseRange(v.range, join(path, 'range'), issues);
      let equals: number | number[] | null = null;
      if (Array.isArray(v.equals)) {
        const bytes = v.equals.map((b, i) => byte(b, join(join(path, 'equals'), i), issues));
        if (range && bytes.length !== range.end - range.start + 1) {
          issues.add(
            join(path, 'equals'),
            `has ${bytes.length} bytes but the range has ${range.end - range.start + 1}`,
          );
        }
        if (bytes.every((b) => b !== null)) equals = bytes as number[];
      } else if (v.equals !== undefined) {
        equals = byte(v.equals, join(path, 'equals'), issues);
      }
      if (issues.list.length > before || !range || equals === null) return null;
      return { kind, range, equals, ...(mask != null ? { mask } : {}) };
    }
    case 'unchanged': {
      const range = parseRange(v.range, join(path, 'range'), issues);
      const exceptRaw =
        v.except === undefined ? [] : Array.isArray(v.except) ? v.except : [v.except];
      const except = exceptRaw.map((e, i) =>
        parseRange(
          e,
          Array.isArray(v.except) ? join(join(path, 'except'), i) : join(path, 'except'),
          issues,
        ),
      );
      if (issues.list.length > before || !range) return null;
      return { kind, range, except: except as Range[], ...(mask != null ? { mask } : {}) };
    }
    case 'register': {
      const register = oneOf(v.register, join(path, 'register'), issues, REGISTERS);
      const equals = byte(v.equals, join(path, 'equals'), issues);
      if (register === null || equals === null) return null;
      return { kind, register, equals };
    }
    case 'flag': {
      const flag = oneOf(v.flag, join(path, 'flag'), issues, Object.keys(FLAG_BITS) as Flag[]);
      const set = bool(v.set, join(path, 'set'), issues);
      if (flag === null || set === null) return null;
      return { kind, flag, set };
    }
    case 'text': {
      const at = int(v.at, join(path, 'at'), issues, 0, 0xffff);
      const text = str(v.equals, join(path, 'equals'), issues);
      if (at === null || text === null) return null;
      const codes = screenCodes(text, join(path, 'equals'), issues);
      if (codes === null) return null;
      if (at + codes.length - 1 > 0xffff) {
        issues.add(join(path, 'equals'), 'runs past $FFFF');
        return null;
      }
      return { kind, at, text, codes };
    }
    case 'count': {
      const range = parseRange(v.range, join(path, 'range'), issues);
      const values = parseRange(v.values, join(path, 'values'), issues);
      if (values && values.end > 0xff) {
        issues.add(join(path, 'values'), 'must be a byte ($00-$FF) or a range of bytes');
      }
      const min =
        v.min === undefined ? undefined : int(v.min, join(path, 'min'), issues, 0, 0x10000);
      const max =
        v.max === undefined ? undefined : int(v.max, join(path, 'max'), issues, 0, 0x10000);
      if (min === undefined && max === undefined) issues.add(path, 'count needs min, max or both');
      if (min != null && max != null && min > max) issues.add(path, 'min is larger than max');
      if (issues.list.length > before || !range || !values) return null;
      return {
        kind,
        range,
        values,
        ...(min != null ? { min } : {}),
        ...(max != null ? { max } : {}),
        ...(mask != null ? { mask } : {}),
      };
    }
    case 'ink': {
      const range = parseRange(v.range, join(path, 'range'), issues);
      if (range && (range.start < SCREEN_START || range.end > SCREEN_END)) {
        issues.add(join(path, 'range'), 'must be inside screen memory ($0400-$07E7)');
      }
      const colour = int(v.equals, join(path, 'equals'), issues, 0, 15);
      const blank = v.blank === undefined ? 0x20 : byte(v.blank, join(path, 'blank'), issues);
      if (issues.list.length > before || !range || colour === null || blank === null) return null;
      return { kind, range, colour, blank };
    }
  }
}

/**
 * Screen codes of check text, encoded like `.text` after `.enc "screen"` (docs/assembler.md, "Text
 * and encodings"): lower-case letters are the capitals the C64 shows. Capitals are rejected, as they
 * would be graphics characters.
 */
function screenCodes(text: string, path: string, issues: Issues): number[] | null {
  if (/[A-Z]/.test(text)) {
    issues.add(
      path,
      `write letters in lower case ("${text.toLowerCase()}"): as with .text under .enc "screen", lower-case letters are the capitals the C64 shows`,
    );
    return null;
  }
  const codes: number[] = [];
  for (const ch of text) {
    const c = encodeChar(ch, 'screen');
    if (c === null) {
      issues.add(path, `"${ch}" has no screen code; check such cells with a memory check`);
      return null;
    }
    codes.push(c);
  }
  return codes;
}

/** Parse one check from lesson data. Reports every problem to `issues`; returns null if any. */
export function parseCheck(v: unknown, path: string, issues: Issues): CheckSpec | null {
  if (!isRecord(v)) {
    issues.add(path, `expected a check (a mapping with id, title and kind), got ${describe(v)}`);
    return null;
  }
  const before = issues.list.length;
  const id = str(v.id, join(path, 'id'), issues);
  if (id !== null && !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    issues.add(join(path, 'id'), `"${id}" should be lower case letters, digits and dashes`);
  }
  const title = str(v.title, join(path, 'title'), issues);
  const kind = oneOf(v.kind, join(path, 'kind'), issues, CHECK_KINDS);
  if (kind === null) return null;
  const base = ['id', 'title'];
  let body: CheckBody | null = null;
  switch (kind) {
    case 'memory':
    case 'unchanged':
    case 'register':
    case 'flag':
    case 'text':
    case 'count':
    case 'ink':
      body = parseCondition(v, kind, path, issues, base);
      break;
    case 'assembles':
      record(v, path, issues, { required: ['kind', ...base] });
      body = { kind };
      break;
    case 'returns':
    case 'cycles': {
      const key = kind === 'returns' ? 'frames' : 'max';
      record(v, path, issues, { required: ['kind', ...base, key] });
      const n = int(
        v[key],
        join(path, key),
        issues,
        1,
        kind === 'returns' ? MAX_FRAMES : 10_000_000,
      );
      if (n !== null) body = kind === 'returns' ? { kind, frames: n } : { kind, max: n };
      break;
    }
    case 'uses':
    case 'avoids': {
      record(v, path, issues, { required: ['kind', ...base, 'instruction'] });
      const m = mnemonic(v.instruction, join(path, 'instruction'), issues);
      if (m !== null) body = { kind, instruction: m };
      break;
    }
    case 'within': {
      record(v, path, issues, { required: ['kind', ...base, 'frames', 'check'] });
      const frames = int(v.frames, join(path, 'frames'), issues, 1, MAX_FRAMES);
      const inner = v.check;
      const innerPath = join(path, 'check');
      if (!isRecord(inner)) {
        issues.add(
          innerPath,
          `expected a condition (memory, unchanged, register or flag), got ${describe(inner)}`,
        );
        break;
      }
      const innerKind = oneOf(inner.kind, join(innerPath, 'kind'), issues, CONDITION_KINDS);
      const condition = innerKind && parseCondition(inner, innerKind, innerPath, issues, []);
      if (frames !== null && condition) body = { kind, frames, condition };
      break;
    }
  }
  if (issues.list.length > before || body === null || id === null || title === null) return null;
  return { ...body, id, title };
}

/** Added in front of every exercise's checks unless the lesson lists its own `assembles` check. */
export const ASSEMBLES_CHECK: CheckSpec = {
  id: 'assembles',
  title: 'Program assembles',
  kind: 'assembles',
};

/** Parse an exercise's list of checks and its run options, and check that they fit together. */
export function parseChecks(
  v: unknown,
  run: RunOptions,
  path: string,
  issues: Issues,
): CheckSpec[] {
  const raw = list(v, path, issues) ?? [];
  const checks: CheckSpec[] = [];
  const ids = new Set<string>();
  raw.forEach((c, i) => {
    const p = join(path, i);
    const check = parseCheck(c, p, issues);
    if (!check) return;
    if (ids.has(check.id)) issues.add(join(p, 'id'), `"${check.id}" is used by another check`);
    ids.add(check.id);
    if ((check.kind === 'returns' || check.kind === 'within') && check.frames > run.frames) {
      issues.add(
        join(p, 'frames'),
        `${check.frames} is longer than the exercise lets the program run (frames: ${run.frames})`,
      );
    }
    if ((check.kind === 'returns' || check.kind === 'cycles') && run.stop !== 'return') {
      issues.add(join(p, 'kind'), `"${check.kind}" needs the exercise's stop: return`);
    }
    if (check.kind === 'assembles' && i !== 0) {
      issues.add(join(p, 'kind'), 'an assembles check must come first');
    }
    checks.push(check);
  });
  if (Array.isArray(v) && raw.length === 0) issues.add(path, 'needs at least one check');
  if (checks[0]?.kind !== 'assembles') {
    if (ids.has(ASSEMBLES_CHECK.id)) issues.add(path, `the id "${ASSEMBLES_CHECK.id}" is reserved`);
    checks.unshift({ ...ASSEMBLES_CHECK });
  }
  return checks;
}

/** Parse the run options of an exercise from its `entry`, `frames` and `stop` keys. */
export function parseRunOptions(
  v: Record<string, unknown>,
  path: string,
  issues: Issues,
): RunOptions {
  const out: RunOptions = { ...DEFAULT_RUN };
  if (v.entry !== undefined)
    out.entry = int(v.entry, join(path, 'entry'), issues, 0x080d, 0xffff) ?? out.entry;
  if (v.frames !== undefined)
    out.frames = int(v.frames, join(path, 'frames'), issues, 1, MAX_FRAMES) ?? out.frames;
  if (v.stop !== undefined)
    out.stop = oneOf(v.stop, join(path, 'stop'), issues, ['return', 'frames'] as const) ?? out.stop;
  return out;
}
