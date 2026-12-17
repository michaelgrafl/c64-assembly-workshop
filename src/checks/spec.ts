// Check specifications: the types, and parsing them from lesson data (YAML) with strict validation.
// The meaning of each kind is documented in docs/lesson-format.md.
import { MNEMONICS, type Mnemonic } from '../assembler';
import { C64_KEYS, isC64Key, type C64Key } from '../emulator/keyboard';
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
  | { kind: 'ink'; range: Range; colour: number; blank: number }
  /** T-070: the byte at `address` changed by `amount` since the end of the previous frame. */
  | ChangeCondition
  /** T-083: a sprite's switch, position (9th X bit included), colour and data. */
  | SpriteCondition
  /** T-083: a sprite moved by `dx`, `dy` since the end of the previous frame. */
  | SpriteMovesCondition
  /** T-085: the colour of the border or the screen at a raster line of the picture. */
  | PictureCondition
  /** T-087: what the program has stored to the SID, and whether a voice sounds. */
  | SidCondition;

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
  /** T-070: when a state check is judged (`after`, `every`, `by`); absent: when the run ends. */
  when?: Timing;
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
  'change',
  'sprite',
  'sprite-moves',
  'picture',
  'sid',
];
const CONDITION_KINDS = [
  'memory',
  'unchanged',
  'register',
  'flag',
  'text',
  'count',
  'ink',
  'sprite',
  'picture',
  'sid',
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
    change: { required: ['address', 'amount'], optional: ['mask'] },
    sprite: { required: ['sprite'], optional: [...SPRITE_KEYS] },
    'sprite-moves': { required: ['sprite', 'dx', 'dy'] },
    picture: { required: ['line', 'equals'], optional: ['where'] },
    sid: { required: [], optional: [...SID_KEYS] },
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
    case 'change':
      return parseChange(v, mask, path, issues);
    case 'sprite':
      return parseSprite(v, path, issues);
    case 'sprite-moves':
      return parseSpriteMoves(v, path, issues);
    case 'picture':
      return parsePicture(v, path, issues);
    case 'sid':
      return parseSid(v, path, issues);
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
    case 'change':
    case 'sprite':
    case 'sprite-moves':
    case 'picture':
    case 'sid':
      body = parseCondition(v, kind, path, issues, [...base, ...TIMING_KEYS]);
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
  const timed =
    (CONDITION_KINDS as readonly string[]).includes(kind) ||
    kind === 'change' ||
    kind === 'sprite-moves';
  const when = timed ? parseTiming(v, kind, path, issues) : undefined;
  if (issues.list.length > before || body === null || id === null || title === null) return null;
  return when ? { ...body, id, title, when } : { ...body, id, title };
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
  /** T-070: false for a scripted run's checks, which share the exercise's assembles check. */
  addAssembles = true,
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
    if (check.when) checkTiming(check.when, run, join(p, timingKey(check.when)), issues);
    if ((check.kind === 'returns' || check.kind === 'within') && check.frames > run.frames) {
      issues.add(
        join(p, 'frames'),
        `${check.frames} is longer than the exercise lets the program run (frames: ${run.frames})`,
      );
    }
    if ((check.kind === 'returns' || check.kind === 'cycles') && run.stop !== 'return') {
      issues.add(join(p, 'kind'), `"${check.kind}" needs the exercise's stop: return`);
    }
    if (check.kind === 'assembles' && (i !== 0 || !addAssembles)) {
      issues.add(
        join(p, 'kind'),
        addAssembles
          ? 'an assembles check must come first'
          : "a scripted run has no assembles check (the exercise's checks have one)",
      );
    }
    checks.push(check);
  });
  if (Array.isArray(v) && raw.length === 0) issues.add(path, 'needs at least one check');
  if (addAssembles && checks[0]?.kind !== 'assembles') {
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

// ---------------------------------------------------------------------------------------------
// T-070 (ADR-0018): checks at a frame, the `change` condition, and scripted runs with input.
// Frame F is the F-th stretch of 19 656 cycles after the program's first instruction; "at the end
// of frame F" is F × 19 656 cycles after it. See docs/lesson-format.md, "Scripted runs".

/** When a state check is judged. Frames count from 1 at the program's first instruction. */
export type Timing =
  /** At the end of frame `frame`. */
  | { at: 'after'; frame: number }
  /** At the end of every frame from `from` to `to`. */
  | { at: 'every'; from: number; to: number }
  /** At the end of at least one frame from `from` to `to`. */
  | { at: 'by'; from: number; to: number };

export const TIMING_KEYS = ['after', 'every', 'by'] as const;

/** The byte at `address` (after `mask`) is its value at the end of the previous frame plus `amount`. */
export interface ChangeCondition {
  kind: 'change';
  address: number;
  /** Signed: -2 means it went down by 2 (modulo 256). 0: it did not change. */
  amount: number;
  mask?: number;
}

function parseChange(
  v: Record<string, unknown>,
  mask: number | null | undefined,
  path: string,
  issues: Issues,
): ChangeCondition | null {
  const address = int(v.address, join(path, 'address'), issues, 0, 0xffff);
  const amount = int(v.amount, join(path, 'amount'), issues, -255, 255);
  if (address === null || amount === null || mask === null) return null;
  return { kind: 'change', address, amount, ...(mask !== undefined ? { mask } : {}) };
}

/** Frame numbers as lessons write them: `15`, `5-15`, or `5-` (to the last frame of the run). */
export interface FrameSpan {
  from: number;
  /** Null: the last frame of the run. */
  to: number | null;
}

export function parseFrameSpan(
  v: unknown,
  path: string,
  issues: Issues,
  open: boolean,
): FrameSpan | null {
  const text = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : null;
  const m = text === null ? null : /^(\d+)\s*(?:[-–]\s*(\d*))?$/.exec(text);
  const example = open ? '15, "5-15" or "5-"' : '15 or "5-15"';
  if (!m || (!open && m[2] === '')) {
    issues.add(path, `expected frames such as ${example}, got ${describe(v)}`);
    return null;
  }
  const from = Number(m[1]);
  const to = m[2] === undefined ? from : m[2] === '' ? null : Number(m[2]);
  if (from < 1 || from > MAX_FRAMES || (to !== null && (to < from || to > MAX_FRAMES))) {
    issues.add(path, `frames ${text} must go upwards from 1 and stay within ${MAX_FRAMES}`);
    return null;
  }
  return { from, to };
}

function parseTiming(
  v: Record<string, unknown>,
  kind: CheckKind,
  path: string,
  issues: Issues,
): Timing | undefined {
  const given = TIMING_KEYS.filter((k) => v[k] !== undefined);
  if (given.length > 1) {
    issues.add(path, `use one of after, every and by, not ${given.join(' and ')}`);
    return undefined;
  }
  const key = given[0];
  if (key === undefined) {
    if (kind === 'change' || kind === 'sprite-moves') {
      issues.add(
        path,
        `a ${kind} check compares two frames, so it needs after, every or by (e.g. every: 5-15)`,
      );
    }
    return undefined;
  }
  const span = parseFrameSpan(v[key], join(path, key), issues, false);
  if (!span) return undefined;
  if (key === 'after') {
    if (span.to !== span.from) {
      issues.add(join(path, key), 'after takes one frame; use every or by for a range');
      return undefined;
    }
    return { at: 'after', frame: span.from };
  }
  // `by: 15` means frames 1 to 15; `every: 15` means frame 15 only.
  const from = key === 'by' && span.to === span.from ? 1 : span.from;
  return { at: key, from, to: span.to! };
}

function timingKey(t: Timing): string {
  return t.at;
}

function lastFrame(t: Timing): number {
  return t.at === 'after' ? t.frame : t.to;
}

function checkTiming(t: Timing, run: RunOptions, path: string, issues: Issues): void {
  if (lastFrame(t) > run.frames) {
    issues.add(path, `frame ${lastFrame(t)} is later than the run lasts (frames: ${run.frames})`);
  }
}

/** Joystick bits as `Machine.setJoystick` takes them (bit 0 up … bit 4 fire). */
export const JOYSTICK_BITS = { up: 1, down: 2, left: 4, right: 8, fire: 16 } as const;
export type JoystickDirection = keyof typeof JOYSTICK_BITS;

/** Input held during frames `from` to `to`: joystick states and C64 keys. */
export interface InputHold {
  from: number;
  to: number;
  /** Mask of JOYSTICK_BITS for port 1 and port 2; 0 for none. */
  joy1: number;
  joy2: number;
  keys: C64Key[];
  /**
   * T-088: bytes the test stores into memory at the start of frame `from` (once), as if the
   * program had: a project's tests put the ball somewhere or set a counter this way.
   */
  set?: { address: number; value: number }[];
}

/** One run of an exercise's program with scripted input, and the checks judged on it. */
export interface ScriptedRun {
  id: string;
  /** Plain words shown with its results, e.g. "With the joystick held left". */
  title: string;
  /** How long this run lasts; the exercise's other run options apply. */
  options: RunOptions;
  input: InputHold[];
  checks: CheckSpec[];
}

function parseJoystick(v: unknown, path: string, issues: Issues): number | null {
  const words =
    typeof v === 'string' ? v.split(/[\s,+]+/).filter(Boolean) : Array.isArray(v) ? v : null;
  const names = Object.keys(JOYSTICK_BITS) as JoystickDirection[];
  if (!words || words.length === 0) {
    issues.add(path, `expected directions such as left, [up, fire] or none, got ${describe(v)}`);
    return null;
  }
  let mask = 0;
  for (const w of words) {
    if (w === 'none' && words.length === 1) return 0;
    const d = oneOf(w, path, issues, [...names, 'none'] as const);
    if (d === null) return null;
    if (d === 'none') {
      issues.add(path, 'none cannot be combined with directions');
      return null;
    }
    mask |= JOYSTICK_BITS[d];
  }
  return mask;
}

function parseKeys(v: unknown, path: string, issues: Issues): C64Key[] | null {
  const raw = Array.isArray(v) ? v : [v];
  const keys: C64Key[] = [];
  raw.forEach((k, i) => {
    const p = Array.isArray(v) ? join(path, i) : path;
    const name = typeof k === 'string' || typeof k === 'number' ? String(k).toUpperCase() : '';
    if (isC64Key(name)) keys.push(name);
    else {
      const lower = C64_KEYS.map((c) => c.toLowerCase());
      issues.add(
        p,
        `expected a C64 key such as space, a, return or f1, got ${describe(k)}${suggest(name.toLowerCase(), lower)}`,
      );
    }
  });
  return keys.length === raw.length ? keys : null;
}

/** `{ $c012: 200, $c015: 2 }`: one byte per address. */
function parseSet(
  v: unknown,
  path: string,
  issues: Issues,
): { address: number; value: number }[] | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v) || Object.keys(v).length === 0) {
    issues.add(path, `expected addresses and bytes such as { $c012: 200 }, got ${describe(v)}`);
    return null;
  }
  const out: { address: number; value: number }[] = [];
  let ok = true;
  for (const [key, raw] of Object.entries(v)) {
    const address = int(parseNumber(key) ?? key, join(path, key), issues, 0, 0xffff);
    const value = int(raw, join(path, key), issues, 0, 0xff);
    if (address === null || value === null) ok = false;
    else out.push({ address, value });
  }
  return ok ? out : null;
}

function parseInput(v: unknown, frames: number, path: string, issues: Issues): InputHold[] {
  const holds: InputHold[] = [];
  (list(v, path, issues) ?? []).forEach((h, i) => {
    const p = join(path, i);
    const r = record(h, p, issues, {
      required: ['frames'],
      optional: ['joy1', 'joy2', 'keys', 'set'],
    });
    if (!r) return;
    const before = issues.list.length;
    const span = parseFrameSpan(r.frames, join(p, 'frames'), issues, true);
    if (span && span.from > frames) {
      issues.add(join(p, 'frames'), `frame ${span.from} is later than the run lasts (${frames})`);
    }
    const joy1 = r.joy1 === undefined ? 0 : parseJoystick(r.joy1, join(p, 'joy1'), issues);
    const joy2 = r.joy2 === undefined ? 0 : parseJoystick(r.joy2, join(p, 'joy2'), issues);
    const keys = r.keys === undefined ? [] : parseKeys(r.keys, join(p, 'keys'), issues);
    const set = r.set === undefined ? undefined : parseSet(r.set, join(p, 'set'), issues);
    if (
      r.joy1 === undefined &&
      r.joy2 === undefined &&
      r.keys === undefined &&
      r.set === undefined
    ) {
      issues.add(p, 'says what is held: joy1, joy2 or keys (or what is set)');
    }
    if (set && span && span.to !== span.from) {
      issues.add(join(p, 'frames'), 'an entry with set names one frame, such as 10');
    }
    if (issues.list.length > before || !span || joy1 === null || joy2 === null || !keys) return;
    holds.push({
      from: span.from,
      to: Math.min(span.to ?? frames, frames),
      joy1,
      joy2,
      keys,
      ...(set ? { set } : {}),
    });
  });
  return holds;
}

/**
 * Parse an exercise's `runs`. `ids` holds the ids of the exercise's own checks; a run's check ids
 * must be unique across the whole exercise (hints and progress refer to them) and are added.
 */
export function parseRuns(
  v: unknown,
  exercise: RunOptions,
  path: string,
  issues: Issues,
  ids: Set<string>,
): ScriptedRun[] {
  const runs: ScriptedRun[] = [];
  const runIds = new Set<string>();
  const raw = list(v, path, issues) ?? [];
  if (Array.isArray(v) && raw.length === 0) issues.add(path, 'needs at least one run');
  raw.forEach((x, i) => {
    const p = join(path, i);
    const r = record(x, p, issues, {
      required: ['id', 'title', 'checks'],
      optional: ['frames', 'input'],
    });
    if (!r) return;
    const before = issues.list.length;
    const id = str(r.id, join(p, 'id'), issues);
    if (id !== null && !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
      issues.add(join(p, 'id'), `"${id}" should be lower case letters, digits and dashes`);
    }
    if (id !== null && runIds.has(id)) issues.add(join(p, 'id'), `"${id}" is used by another run`);
    if (id !== null) runIds.add(id);
    const title = str(r.title, join(p, 'title'), issues);
    const frames =
      r.frames === undefined
        ? exercise.frames
        : (int(r.frames, join(p, 'frames'), issues, 1, MAX_FRAMES) ?? exercise.frames);
    const options: RunOptions = { ...exercise, frames };
    const input =
      r.input === undefined ? [] : parseInput(r.input, frames, join(p, 'input'), issues);
    const checks = parseChecks(r.checks, options, join(p, 'checks'), issues, false);
    checks.forEach((c, j) => {
      if (ids.has(c.id)) {
        issues.add(join(join(join(p, 'checks'), j), 'id'), `"${c.id}" is used by another check`);
      }
      ids.add(c.id);
    });
    if (issues.list.length > before || id === null || title === null) return;
    runs.push({ id, title, options, input, checks });
  });
  return runs;
}

// ---------------------------------------------------------------------------------------------
// T-083: sprite checks. A sprite's state is read from the VIC-II registers as the CPU sees them
// (C64 Programmer's Reference Guide, chapter 3, "Sprites"; checked in
// src/course/facts-module-6.test.ts): X in $D000 + 2n with its 9th bit in bit n of $D010, Y in
// $D001 + 2n, on/off in bit n of $D015, the colour in $D027 + n (low 4 bits), and the pointer in
// the last 8 bytes of screen memory (screen + $3F8 + n), whose value x 64 is the address of the
// data in the VIC-II's 16 KB bank. See docs/lesson-format.md, "Sprite checks".

/** Keys of a `sprite` check besides `sprite`; at least one must be given. */
export const SPRITE_KEYS = ['on', 'x', 'y', 'colour', 'pointer', 'data'] as const;

/** A value, or an inclusive range of values. */
export interface ValueSpan {
  min: number;
  max: number;
}

/** What a `sprite` check requires of sprite `sprite` (0-7); keys left out are not looked at. */
export interface SpriteCondition {
  kind: 'sprite';
  sprite: number;
  on?: boolean;
  /** The 9-bit X position, 0-511. */
  x?: ValueSpan;
  y?: ValueSpan;
  colour?: number;
  pointer?: number;
  /** The address of its 63 bytes: pointer x 64 in the VIC-II's bank. */
  data?: number;
}

/** Sprite `sprite` moved by `dx` (9-bit X) and `dy` since the end of the previous frame. */
export interface SpriteMovesCondition {
  kind: 'sprite-moves';
  sprite: number;
  dx: number;
  dy: number;
}

/** `172`, `$ac`, or a range `32-328` / `$20-$148`. */
function valueSpan(v: unknown, path: string, issues: Issues, max: number): ValueSpan | null {
  if (typeof v === 'string' && /[0-9a-f]\s*[-–]/i.test(v)) {
    const parts = v.split(/[-–]/).map((p) => parseNumber(p.trim()));
    const [lo, hi] = parts;
    if (parts.length !== 2 || lo == null || hi == null || lo > hi || hi > max) {
      issues.add(
        path,
        `expected a number or a range going upwards, such as "32-328" (0-${max}), got ${describe(v)}`,
      );
      return null;
    }
    return { min: lo, max: hi };
  }
  const n = int(v, path, issues, 0, max);
  return n === null ? null : { min: n, max: n };
}

function parseSprite(
  v: Record<string, unknown>,
  path: string,
  issues: Issues,
): SpriteCondition | null {
  const before = issues.list.length;
  const sprite = int(v.sprite, join(path, 'sprite'), issues, 0, 7);
  if (SPRITE_KEYS.every((k) => v[k] === undefined)) {
    issues.add(path, `a sprite check needs at least one of ${SPRITE_KEYS.join(', ')}`);
  }
  const out: SpriteCondition = { kind: 'sprite', sprite: sprite ?? 0 };
  const set = <K extends keyof SpriteCondition>(key: K, value: SpriteCondition[K] | null) => {
    if (value !== null) out[key] = value;
  };
  if (v.on !== undefined) set('on', bool(v.on, join(path, 'on'), issues));
  if (v.x !== undefined) set('x', valueSpan(v.x, join(path, 'x'), issues, 511));
  if (v.y !== undefined) set('y', valueSpan(v.y, join(path, 'y'), issues, 255));
  if (v.colour !== undefined) set('colour', int(v.colour, join(path, 'colour'), issues, 0, 15));
  if (v.pointer !== undefined) set('pointer', byte(v.pointer, join(path, 'pointer'), issues));
  if (v.data !== undefined) {
    const data = int(v.data, join(path, 'data'), issues, 0, 0xffc0);
    if (data !== null && data % 64 !== 0) {
      issues.add(
        join(path, 'data'),
        `sprite data starts at a multiple of 64; ${describe(v.data)} is not`,
      );
    }
    set('data', data);
  }
  if (issues.list.length > before || sprite === null) return null;
  return out;
}

function parseSpriteMoves(
  v: Record<string, unknown>,
  path: string,
  issues: Issues,
): SpriteMovesCondition | null {
  const sprite = int(v.sprite, join(path, 'sprite'), issues, 0, 7);
  const dx = int(v.dx, join(path, 'dx'), issues, -511, 511);
  const dy = int(v.dy, join(path, 'dy'), issues, -255, 255);
  if (sprite === null || dx === null || dy === null) return null;
  return { kind: 'sprite-moves', sprite, dx, dy };
}

// ---------------------------------------------------------------------------------------------
// T-085: picture checks, for raster splits (module 7 on). The check looks at one raster line of
// the picture the emulated VIC-II drew: its border, or the screen (the display window) between
// the borders. See docs/lesson-format.md, "Picture checks"; measured in src/checks/picture.test.ts.

/** The raster lines the picture shows (`FIRST_VISIBLE_LINE` … + `SCREEN_HEIGHT` − 1 of the emulator). */
export const PICTURE_LINES = { first: 15, last: 286 } as const;
/** The raster lines of the display window with 25 rows: the first and last line of the characters. */
export const WINDOW_LINES = { first: 51, last: 250 } as const;

export interface PictureCondition {
  kind: 'picture';
  /** A raster line, as `$D012` (with bit 7 of `$D011`) counts them. */
  line: number;
  /** `border`: the side borders of the line; `screen`: its most common colour between them. */
  where: 'border' | 'screen';
  colour: number;
}

function parsePicture(
  v: Record<string, unknown>,
  path: string,
  issues: Issues,
): PictureCondition | null {
  const before = issues.list.length;
  const line = int(v.line, join(path, 'line'), issues, PICTURE_LINES.first, PICTURE_LINES.last);
  const colour = int(v.equals, join(path, 'equals'), issues, 0, 15);
  const where = v.where === undefined ? 'border' : v.where;
  if (where !== 'border' && where !== 'screen') {
    issues.add(join(path, 'where'), `expected border or screen, got ${describe(where)}`);
    return null;
  }
  if (
    where === 'screen' &&
    line !== null &&
    (line < WINDOW_LINES.first || line > WINDOW_LINES.last)
  ) {
    issues.add(
      join(path, 'line'),
      `the screen is on raster lines ${WINDOW_LINES.first} to ${WINDOW_LINES.last}; line ${line} is border`,
    );
  }
  if (issues.list.length > before || line === null || colour === null) return null;
  return { kind: 'picture', line, where, colour };
}

// ---------------------------------------------------------------------------------------------
// T-087: SID checks, for sound (module 9 on). The SID's registers cannot be read back by a
// program, so a `memory` check on $D400-$D418 would not see them; this check looks at the
// registers as last written and at the envelope (`Machine.sid`). See docs/lesson-format.md,
// "SID checks"; measured in src/checks/sid.test.ts.

export const SID_WAVEFORMS = ['triangle', 'sawtooth', 'pulse', 'noise'] as const;
export type SidWaveform = (typeof SID_WAVEFORMS)[number];
export const SID_KEYS = [
  'voice',
  'frequency',
  'pulse',
  'waveform',
  'gate',
  'attack',
  'decay',
  'sustain',
  'release',
  'sounding',
  'volume',
] as const;
/** The keys that need a `voice`. */
const SID_VOICE_KEYS = SID_KEYS.filter((k) => k !== 'voice' && k !== 'volume');

/** What a `sid` check requires; keys left out are not looked at. */
export interface SidCondition {
  kind: 'sid';
  /** 1 to 3; needed by every key but `volume`. */
  voice?: number;
  /** The 16-bit frequency register (low byte first in the SID). */
  frequency?: ValueSpan;
  /** The 12-bit pulse width. */
  pulse?: ValueSpan;
  /** The one waveform bit set in the control register; `none` for no waveform. */
  waveform?: SidWaveform | 'none';
  /** Bit 0 of the control register. */
  gate?: boolean;
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
  /** The voice's envelope level is above 0 (true) or 0 (false). */
  sounding?: boolean;
  /** The low 4 bits of $D418. */
  volume?: number;
}

function parseSid(v: Record<string, unknown>, path: string, issues: Issues): SidCondition | null {
  const before = issues.list.length;
  if (SID_KEYS.every((k) => k === 'voice' || v[k] === undefined)) {
    issues.add(path, `a sid check needs at least one of ${SID_KEYS.slice(1).join(', ')}`);
  }
  const out: SidCondition = { kind: 'sid' };
  const set = <K extends keyof SidCondition>(key: K, value: SidCondition[K] | null) => {
    if (value !== null) out[key] = value;
  };
  if (v.voice !== undefined) set('voice', int(v.voice, join(path, 'voice'), issues, 1, 3));
  else if (SID_VOICE_KEYS.some((k) => v[k] !== undefined)) {
    issues.add(path, 'say which voice: voice: 1, 2 or 3');
  }
  if (v.frequency !== undefined) {
    set('frequency', valueSpan(v.frequency, join(path, 'frequency'), issues, 0xffff));
  }
  if (v.pulse !== undefined) set('pulse', valueSpan(v.pulse, join(path, 'pulse'), issues, 0xfff));
  if (v.waveform !== undefined) {
    const w = v.waveform;
    if (w === 'none' || (SID_WAVEFORMS as readonly unknown[]).includes(w)) {
      set('waveform', w as SidWaveform | 'none');
    } else {
      issues.add(
        join(path, 'waveform'),
        `expected ${SID_WAVEFORMS.join(', ')} or none, got ${describe(w)}`,
      );
    }
  }
  if (v.gate !== undefined) set('gate', bool(v.gate, join(path, 'gate'), issues));
  for (const k of ['attack', 'decay', 'sustain', 'release', 'volume'] as const) {
    if (v[k] !== undefined) set(k, int(v[k], join(path, k), issues, 0, 15));
  }
  if (v.sounding !== undefined) set('sounding', bool(v.sounding, join(path, 'sounding'), issues));
  return issues.list.length > before ? null : out;
}
