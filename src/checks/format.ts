// Number parsing and the formatting used in learner-facing check messages.

/** `$0E` */
export function hex2(n: number): string {
  return '$' + (n & 0xff).toString(16).toUpperCase().padStart(2, '0');
}

/** `$D800` */
export function hex4(n: number): string {
  return '$' + (n & 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

/** `$0400–$0427`, or `$D020` for a one-byte range. */
export function rangeText(start: number, end: number): string {
  return start === end ? hex4(start) : `${hex4(start)}–${hex4(end)}`;
}

/** `19 656`: thousands separated by a space, as in the mockups. */
export function groupDigits(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** `1 frame`, `3 frames` */
export function plural(n: number, word: string): string {
  return `${groupDigits(n)} ${word}${n === 1 ? '' : 's'}`;
}

export const SCREEN_START = 0x0400;
export const SCREEN_END = 0x07e7;
export const COLOR_RAM_START = 0xd800;
const SCREEN_CELLS = 1000;

/**
 * Where an address is, for a learner: `row 1, column 0` for screen memory ($0400-$07E7) and
 * colour RAM ($D800-$DBE7), both 40 x 25 cells laid out row by row (C64-Wiki, "Screen RAM" and
 * "Color RAM"). Rows and columns count from 0, like the X register does. Empty elsewhere.
 */
export function describeAddress(addr: number): string {
  for (const base of [SCREEN_START, COLOR_RAM_START]) {
    const offset = addr - base;
    if (offset >= 0 && offset < SCREEN_CELLS) {
      return `row ${Math.floor(offset / 40)}, column ${offset % 40}`;
    }
  }
  return '';
}

/**
 * Parse a number as lessons write it: a YAML number (decimal), or a string in assembler notation:
 * `$d020` (hex), `%0101` (binary) or `53280` (decimal). Returns null if it is not one.
 */
export function parseNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  if (typeof value !== 'string') return null;
  const s = value.trim();
  let m: RegExpMatchArray | null;
  if ((m = /^\$([0-9a-f]+)$/i.exec(s))) return parseInt(m[1]!, 16);
  if ((m = /^%([01]+)$/.exec(s))) return parseInt(m[1]!, 2);
  if ((m = /^([0-9]+)$/.exec(s))) return parseInt(m[1]!, 10);
  return null;
}

/**
 * The 16 colours by number (C64 Programmer's Reference Guide, "Screen colour memory table" / C64-Wiki
 * "Color", https://www.c64-wiki.com/wiki/Color).
 */
export const COLOUR_NAMES: readonly string[] = [
  'black',
  'white',
  'red',
  'cyan',
  'purple',
  'green',
  'blue',
  'yellow',
  'orange',
  'brown',
  'light red',
  'dark grey',
  'grey',
  'light green',
  'light blue',
  'light grey',
];

/** `$07 (yellow)`: a colour number and its name (only the low 4 bits count). */
export function colourText(n: number): string {
  return `${hex2(n & 0x0f)} (${COLOUR_NAMES[n & 0x0f]})`;
}

/**
 * How a screen code looks in the C64's default (upper case and graphics) character set, for
 * messages: `@`, `A`-`Z`, `[ £ ] ↑ ←`, and space to `?` as in ASCII (screen code table,
 * https://sta.c64.org/cbm64scr.html). Anything else is written as `{$51}`.
 */
export function screenCodeText(code: number): string {
  if (code === 0x00) return '@';
  if (code >= 0x01 && code <= 0x1a) return String.fromCharCode(0x40 + code);
  const extra: Record<number, string> = { 0x1b: '[', 0x1c: '£', 0x1d: ']', 0x1e: '↑', 0x1f: '←' };
  if (extra[code] !== undefined) return extra[code];
  if (code >= 0x20 && code <= 0x3f) return String.fromCharCode(code);
  return `{${hex2(code)}}`;
}
