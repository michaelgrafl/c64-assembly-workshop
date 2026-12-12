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
