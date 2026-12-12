// The Reference tab's data (T-078): the 56 instructions with their modes, bytes, cycles and flags,
// the memory landmarks, which lesson introduces each, and the search. Pure TS, no DOM.
//
// Opcodes, modes and sizes come from the assembler's own table (OPCODES, MODE_SIZE); cycles and
// flags from timing.ts (measured in the emulator by timing.test.ts); the words from text.ts.
import { MODE_SIZE, OPCODES, type Mnemonic, type Mode } from '../assembler';
import { LANDMARKS, type Landmark } from '../course/modules';
import type { Lesson } from '../course/lesson';
import type { Progress } from '../course/progress';
import { INSTRUCTION_TEXT, LANDMARK_TEXT, MODE_LABEL, modeSyntax } from './text';
import { TIMING, type Extra, type FlagEffect, type FlagName, type Flags } from './timing';

export { TIMING, type Extra, type FlagEffect, type FlagName, type Flags } from './timing';
export { INSTRUCTION_TEXT, LANDMARK_TEXT, MODE_LABEL, modeSyntax } from './text';

export interface ModeRow {
  mode: Mode;
  /** In plain words: "zero page,X". */
  label: string;
  /** As our assembler takes it: `lda $fb,x`. */
  syntax: string;
  opcode: number;
  bytes: number;
  cycles: number;
  extra?: Extra;
}

export interface InstructionEntry {
  kind: 'instruction';
  mnemonic: Mnemonic;
  summary: string;
  note?: string;
  modes: ModeRow[];
  flags: Flags;
  /** Lower-case text the search looks in. */
  haystack: string;
  /** The part of it that ranks first: the name, the search words, the flags. */
  keywords: string;
}

export interface MemoryEntry {
  kind: 'memory';
  landmark: Landmark;
  /** `$FB` for zero page, `$D020` otherwise, as the lessons write them. */
  label: string;
  description: string;
  haystack: string;
  keywords: string;
}

export type Entry = InstructionEntry | MemoryEntry;

/** The order the flags are listed in, as the register box shows them (N V - B D I Z C). */
export const FLAG_ORDER: readonly FlagName[] = ['n', 'v', 'd', 'i', 'z', 'c'];
const FLAG_WORD: Record<FlagName, string> = {
  n: 'negative',
  v: 'overflow',
  d: 'decimal',
  i: 'interrupt',
  z: 'zero',
  c: 'carry',
};

export function hex(n: number, digits: number): string {
  return '$' + n.toString(16).toUpperCase().padStart(digits, '0');
}

export function addressLabel(address: number): string {
  return hex(address, address < 0x100 ? 2 : 4);
}

function plain(text: string): string {
  return text.replace(/`/g, '').toLowerCase();
}

/** Every official instruction, alphabetically. */
export function instructionEntries(): InstructionEntry[] {
  return (Object.keys(OPCODES) as Mnemonic[]).sort().map((mnemonic) => {
    const text = INSTRUCTION_TEXT[mnemonic];
    const timing = TIMING[mnemonic];
    const modes = (Object.entries(OPCODES[mnemonic]) as [Mode, number][]).map(([mode, opcode]) => {
      const c = timing.cycles[mode];
      if (!c) throw new Error(`timing.ts has no cycles for ${mnemonic} ${mode}`);
      const row: ModeRow = {
        mode,
        label: MODE_LABEL[mode],
        syntax: modeSyntax(mnemonic, mode),
        opcode,
        bytes: MODE_SIZE[mode],
        cycles: c[0],
      };
      if (c[1]) row.extra = c[1];
      return row;
    });
    const flagWords =
      timing.flags === 'stack'
        ? Object.values(FLAG_WORD).join(' ')
        : (Object.keys(timing.flags) as FlagName[]).map((f) => FLAG_WORD[f]).join(' ');
    const entry: InstructionEntry = {
      kind: 'instruction',
      mnemonic,
      summary: text.summary,
      modes,
      flags: timing.flags,
      haystack: plain(
        [mnemonic, text.summary, text.note ?? '', text.words ?? '', flagWords].join(' '),
      ),
      keywords: [mnemonic, text.words ?? '', flagWords].join(' ').toLowerCase(),
    };
    if (text.note) entry.note = text.note;
    return entry;
  });
}

/** Every memory landmark, in LANDMARKS order (course order). */
export function memoryEntries(): MemoryEntry[] {
  return LANDMARKS.map((landmark) => {
    const description = LANDMARK_TEXT[landmark.address] ?? landmark.name;
    const label = addressLabel(landmark.address);
    const four = landmark.address.toString(16).padStart(4, '0');
    return {
      kind: 'memory',
      landmark,
      label,
      description,
      haystack: plain([label, '$' + four, landmark.name, description].join(' ')),
      keywords: plain([label, '$' + four, landmark.name].join(' ')),
    };
  });
}

/** How a flag effect reads in the tab: "N Z C V from the result", "sets I", … */
export function flagSummary(flags: Flags): string {
  if (flags === 'stack') return 'all six pulled from the stack';
  const groups = new Map<FlagEffect, string[]>();
  for (const f of FLAG_ORDER) {
    const e = flags[f];
    if (e) groups.set(e, [...(groups.get(e) ?? []), f.toUpperCase()]);
  }
  if (groups.size === 0) return 'none change';
  const parts: string[] = [];
  const result = groups.get('result');
  if (result) parts.push(`${result.join(' ')} from the result`);
  if (groups.get('bit7')) parts.push('N = bit 7 of the byte');
  if (groups.get('bit6')) parts.push('V = bit 6 of the byte');
  const set = groups.get('set');
  if (set) parts.push(`sets ${set.join(' ')}`);
  const clear = groups.get('clear');
  if (clear) parts.push(`clears ${clear.join(' ')}`);
  return parts.join(', ');
}

/** What an Extra adds, for the note under the modes table. */
export const EXTRA_NOTE: Record<Extra, string> = {
  page: '+1 cycle when adding the index crosses into the next page',
  branch: '+1 cycle when it branches, +2 when the label is on another page',
};

// ---------------------------------------------------------------------------------------------
// Which lesson introduces what, and what the learner has met

export interface Introductions {
  instructions: Map<Mnemonic, Lesson>;
  addresses: Map<number, Lesson>;
}

/** The lesson that introduces each instruction and landmark (front matter `introduces`). */
export function introductions(lessons: readonly Lesson[]): Introductions {
  const instructions = new Map<Mnemonic, Lesson>();
  const addresses = new Map<number, Lesson>();
  for (const l of lessons) {
    for (const m of l.introduces.instructions) if (!instructions.has(m)) instructions.set(m, l);
    for (const a of l.introduces.addresses) if (!addresses.has(a)) addresses.set(a, l);
  }
  return { instructions, addresses };
}

/**
 * The lessons the learner has met: the lesson on screen, and every lesson with saved progress.
 * A lesson gets saved progress as soon as the learner does anything in it (moves to another step,
 * answers a question, edits code or notes), so every completed lesson is among them. An item
 * counts as met once the lesson that introduces it is: the learner has seen it introduced, even
 * before finishing that lesson. Merely having had a lesson on screen once leaves no trace in the
 * progress, so such a lesson counts only while it is on screen.
 */
export function metLessons(
  lessons: readonly Lesson[],
  p: Progress,
  current: string | null,
): Set<string> {
  const met = new Set<string>();
  for (const l of lessons) if (p.lessons[l.id] || l.id === current) met.add(l.id);
  return met;
}

// ---------------------------------------------------------------------------------------------
// Search

/** A query that reads as an address: `$d020`, `d020`, `$fb`. Null otherwise. */
function addressQuery(q: string): string | null {
  const m = /^\$?([0-9a-f]{1,4})$/.exec(q);
  return m ? m[1]! : null;
}

/**
 * Entries matching the query: every word of it must occur in the entry (name, sentences, search
 * words, flag names). An address query (`d020`, `$d020`, `$fb`) also matches a landmark whose
 * address starts with those digits, written with 2 or 4 digits. Exact names and addresses come
 * first, then entries with every word in their name or search words, then the rest, each group in
 * the entries' order. An empty query matches everything.
 */
export function search<E extends Entry>(entries: readonly E[], query: string): E[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...entries];
  const words = q.split(/\s+/);
  const addr = addressQuery(q);
  const hits = entries.filter((e) => {
    if (e.kind === 'memory' && addr !== null) {
      const a = e.landmark.address;
      const four = a.toString(16).padStart(4, '0');
      const two = a < 0x100 ? a.toString(16).padStart(2, '0') : null;
      if (parseInt(addr, 16) === a || four.startsWith(addr) || two?.startsWith(addr)) return true;
    }
    return words.every((w) => e.haystack.includes(w));
  });
  const rank = (e: E) => (isExact(e, q) ? 0 : words.every((w) => e.keywords.includes(w)) ? 1 : 2);
  return [0, 1, 2].flatMap((r) => hits.filter((e) => rank(e) === r));
}

/** The entry is exactly what was asked for: the mnemonic, or the address. */
export function isExact(e: Entry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (e.kind === 'instruction') return e.mnemonic === q;
  const addr = addressQuery(q);
  return addr !== null && parseInt(addr, 16) === e.landmark.address;
}

const LANDMARK_LABELS = new Map(LANDMARKS.map((l) => [addressLabel(l.address).toLowerCase(), l]));

/**
 * What a piece of inline code in the lesson text refers to, for opening its entry: the mnemonic
 * of `lda #$05`, or a landmark's address written alone (`$D020`, `$fb`). Null for anything else.
 */
export function refFor(code: string): string | null {
  const text = code.trim().toLowerCase();
  const first = /^[a-z]{3}(?=\s|$)/.exec(text)?.[0];
  if (first && Object.prototype.hasOwnProperty.call(OPCODES, first)) return first;
  return LANDMARK_LABELS.has(text) ? text : null;
}
