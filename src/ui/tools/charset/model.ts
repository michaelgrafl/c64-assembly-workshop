// The character-set editor's model (T-075): a character's 8 bytes, its pixels in hires and
// multicolour text mode, the 64tass source of a set of edited characters, reading pasted source
// back, and where the VIC-II reads its characters. Pure TS, no DOM.
//
// References (each verified in the emulator in model.test.ts):
// - A character is 8 bytes, one per row, the leftmost pixel in bit 7; character n of a set is at
//   the set's address + n x 8: C64 Programmer's Reference Guide, chapter 3, "Programmable
//   characters".
// - The set's address: $D018 bits 1-3 x $800 within the VIC bank; the VIC-II reads the character
//   ROM at $1000-$1FFF of banks 0 and 2, its first 2 KB the upper case and graphics set, the second
//   the lower and upper case set: Bauer, "The MOS 6567/6569 video controller (VIC-II)", 2.4.2,
//   3.2 and 3.7.3.1; Programmer's Reference Guide, chapter 3 and appendix B (the screen codes).
// - Multicolour text mode ($D016 bit 4): a cell whose colour RAM value has bit 3 set shows its
//   character as bit pairs, 00 = $D021, 01 = $D022, 10 = $D023, 11 = colour RAM bits 0-2, each
//   pixel double wide; a cell with bit 3 clear shows it in hires in colours 0-7: Bauer 3.7.3.2.
import { pixelIn, shiftedIn, withPixelIn, type Direction, type Shape } from '../shared/bits';
import {
  INDENT,
  PASTE_ORIGIN,
  assemblePasted,
  formatByte,
  labelFor,
  type ByteFormat,
} from '../shared/source';
import { vicBank, vicSeesCharRom } from '../shared/vic';

export const CHAR_BYTES = 8;
export const CHAR_SIZE = 8;
/** The 2 KB of a character set. */
export const SET_BYTES = 256 * CHAR_BYTES;

const SHAPE: Shape = { bytesPerRow: 1, rows: CHAR_SIZE };

export function blankChar(): number[] {
  return new Array<number>(CHAR_BYTES).fill(0);
}

/** 8 hires pixels across, or 4 double-wide multicolour ones. */
export function charAcross(multicolour: boolean): number {
  return multicolour ? 4 : CHAR_SIZE;
}

export function charPixel(data: ArrayLike<number>, mc: boolean, x: number, y: number): number {
  return pixelIn(SHAPE, data, mc, x, y);
}

export function withCharPixel(
  data: ArrayLike<number>,
  mc: boolean,
  x: number,
  y: number,
  value: number,
): number[] {
  return withPixelIn(SHAPE, data, mc, x, y, value);
}

export function shiftedChar(data: ArrayLike<number>, mc: boolean, dir: Direction): number[] {
  return shiftedIn(SHAPE, data, mc, dir);
}

/** The bytes of screen code `code` in a 2 KB set (or in the 4 KB ROM from `offset`). */
export function charIn(set: ArrayLike<number>, code: number, offset = 0): number[] {
  return Array.from({ length: CHAR_BYTES }, (_, i) => set[offset + code * CHAR_BYTES + i] ?? 0);
}

/** The two sets of the character ROM, by their offset in it. */
export const ROM_SETS = [
  { offset: 0x000, name: 'Upper case and graphics', short: 'ROM set 1' },
  { offset: 0x800, name: 'Lower and upper case', short: 'ROM set 2' },
] as const;

// ---- colours ----------------------------------------------------------------------------------

/** The colour sources of a character's pixels in a cell. */
export interface CharColours {
  /** $D021, background colour 0: hires 0, bit pair 00. */
  background: number;
  /** $D022, background colour 1: bit pair 01. */
  bg1: number;
  /** $D023, background colour 2: bit pair 10. */
  bg2: number;
  /** The cell's colour RAM value: hires 1; in multicolour bits 0-2 for bit pair 11. */
  cell: number;
}

/** The colour number a pixel value shows in (in multicolour only colour RAM's bits 0-2 count). */
export function charColourOf(value: number, mc: boolean, c: CharColours): number {
  if (!mc) return value ? c.cell : c.background;
  return [c.background, c.bg1, c.bg2, c.cell & 7][value & 3]!;
}

// ---- source -----------------------------------------------------------------------------------

/** One character of a set as the tool edits it. */
export interface EditedChar {
  /** The screen code, 0-255. */
  code: number;
  multicolour: boolean;
  bytes: readonly number[];
}

export const hexCode = (code: number) => code.toString(16).padStart(2, '0');

/** The label of one character: the set's name and its screen code in hex, e.g. `bricks_40`. */
export function charLabel(setName: string, code: number): string {
  return `${labelFor(setName, 'chars')}_${hexCode(code)}`;
}

/**
 * A set of characters as 64tass source: a comment, then per character (by screen code) a comment
 * with its screen code and mode, a label and 8 `.byte` lines, one per row. In binary each row
 * shows the picture.
 */
export function charsetSource(
  name: string,
  chars: readonly EditedChar[],
  format: ByteFormat = 'binary',
): string {
  const title = name.trim() || labelFor(name, 'chars');
  const n = chars.length;
  const lines = [
    `; character set "${title}": ${n} character${n === 1 ? '' : 's'} of 8 bytes, one byte per row`,
    "; Character n goes at the set's address + n * 8; the set's address is a multiple of $800.",
  ];
  for (const c of [...chars].sort((a, b) => a.code - b.code)) {
    lines.push(
      `; screen code $${hexCode(c.code)} (${c.code}), ` +
        (c.multicolour
          ? 'multicolour: 01 = $D022, 10 = $D023, 11 = colour RAM (8-15)'
          : 'hires: 1 = colour RAM, 0 = $D021'),
      `${charLabel(name, c.code)}:`,
    );
    for (let y = 0; y < CHAR_BYTES; y++) {
      lines.push(`${INDENT}.byte ${formatByte(c.bytes[y] ?? 0, format)}`);
    }
  }
  return lines.join('\n') + '\n';
}

export type CharParse = { chars: EditedChar[] } | { error: string };

const MARK = 'tool_screen_code_';

/**
 * Characters the learner pasted. Blocks of 8 bytes that follow a `; screen code $NN` comment (as
 * the tool writes them) or a label ending in `_NN` (two hex digits) go to that screen code; the
 * comment's "multicolour" sets the mode. Bytes without either (8, 16, … at most 2048) go to
 * `first`, `first + 1`…
 */
export function parseCharBytes(text: string, first: number): CharParse {
  if (!text.trim()) return { error: 'Paste the bytes of one or more characters first.' };
  // a label before each screen code comment, so the assembler says where its bytes start
  const modes = new Map<number, boolean>();
  let marks = 0;
  const marked = text
    .split('\n')
    .map((line) => {
      const m = /;.*screen code \$([0-9a-f]{1,2})\b/i.exec(line);
      if (!m) return line;
      const code = parseInt(m[1]!, 16);
      modes.set(code, /multicolou?r/i.test(line));
      return `${MARK}${hexCode(code)}_${marks++}:\n${line}`;
    })
    .join('\n');
  const r = assemblePasted(marked);
  if ('error' in r) {
    // the marks add lines: give the learner's line number
    const m = /^Line (\d+):/.exec(r.error);
    if (!m || !marks) return r;
    const lines = marked.split('\n');
    let added = 0;
    for (let i = 0; i < Number(m[1]) - 1 && i < lines.length; i++) {
      if (lines[i]!.startsWith(MARK)) added++;
    }
    return { error: r.error.replace(/^Line \d+/, `Line ${Number(m[1]) - added}`) };
  }
  const { bytes, labels } = r;

  // where each character starts, by address
  const starts = new Map<number, number>();
  for (const [label, addr] of Object.entries(labels)) {
    const m = label.startsWith(MARK)
      ? /^tool_screen_code_([0-9a-f]{2})_/.exec(label)
      : /_([0-9a-f]{2})$/i.exec(label);
    if (!m) continue;
    const at = addr - PASTE_ORIGIN;
    if (!starts.has(at) || label.startsWith(MARK)) starts.set(at, parseInt(m[1]!, 16));
  }
  const say = (n: number) => `${n} byte${n === 1 ? '' : 's'}`;

  if (starts.size === 0) {
    if (bytes.length === 0 || bytes.length % CHAR_BYTES !== 0) {
      return { error: `That is ${say(bytes.length)}; a character has 8 (or 16, 24… for several).` };
    }
    const count = bytes.length / CHAR_BYTES;
    if (first + count > 256) {
      return {
        error: `That is ${count} characters from screen code $${hexCode(first)}: past $FF.`,
      };
    }
    return {
      chars: Array.from({ length: count }, (_, i) => ({
        code: first + i,
        multicolour: false,
        bytes: bytes.slice(i * CHAR_BYTES, (i + 1) * CHAR_BYTES),
      })),
    };
  }

  const order = [...starts].sort((a, b) => a[0] - b[0]);
  if (order[0]![0] > 0) {
    return { error: `There are ${say(order[0]![0])} before the first screen code.` };
  }
  const chars: EditedChar[] = [];
  for (const [i, [at, code]] of order.entries()) {
    const end = order[i + 1]?.[0] ?? bytes.length;
    if (end - at !== CHAR_BYTES) {
      return {
        error: `Screen code $${hexCode(code)} has ${say(end - at)}; a character has 8.`,
      };
    }
    chars.push({ code, multicolour: modes.get(code) ?? false, bytes: bytes.slice(at, end) });
  }
  return { chars };
}

// ---- the set the VIC-II uses ------------------------------------------------------------------

export interface LiveCharset {
  /** Start of the 16 KB the VIC-II sees. */
  bank: number;
  /** The set's address: the bank + $D018 bits 1-3 x $800. */
  addr: number;
  /** Where the VIC-II reads the character ROM: which of its sets; null for RAM. */
  rom: (typeof ROM_SETS)[number] | null;
  /** $D016 bit 4: multicolour text mode. */
  multicolour: boolean;
  /** $D021, $D022, $D023. */
  background: number;
  bg1: number;
  bg2: number;
}

/** The set's address from $D018 and the VIC bank. */
export function charsetAddress(d018: number, bank: number): number {
  return bank + ((d018 >> 1) & 7) * 0x800;
}

/** The character set from the VIC-II registers ($D000-$D02E) and CIA 2's $DD00 and $DD02. */
export function liveCharset(vic: ArrayLike<number>, dd00: number, dd02: number): LiveCharset {
  const bank = vicBank(dd00, dd02);
  const addr = charsetAddress(vic[0x18]!, bank);
  return {
    bank,
    addr,
    rom: vicSeesCharRom(addr) ? ROM_SETS[(addr >> 11) & 1]! : null,
    multicolour: ((vic[0x16]! >> 4) & 1) === 1,
    background: vic[0x21]! & 15,
    bg1: vic[0x22]! & 15,
    bg2: vic[0x23]! & 15,
  };
}
