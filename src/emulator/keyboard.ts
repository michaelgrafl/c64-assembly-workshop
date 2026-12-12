// Text → key codes of the chips C64 keyboard matrix (systems/c64.h, _c64_init_key_map).
// The C64 shows unshifted letters as upper case, so 'A'..'Z' type plain letter keys and
// 'a'..'z' type SHIFT+letter (the graphics characters in the default character set).

/** Special keys, as chips key codes. */
export const KEY = {
  RETURN: 0x0d,
  SPACE: 0x20,
  DEL: 0x01,
  INST: 0x10,
  HOME: 0x0c,
  CLR: 0x02,
  STOP: 0x03,
  RUN: 0x07,
  CURSOR_LEFT: 0x08,
  CURSOR_RIGHT: 0x09,
  CURSOR_DOWN: 0x0a,
  CURSOR_UP: 0x0b,
  LEFT_ARROW: 0x04,
  F1: 0xf1,
  F3: 0xf3,
  F5: 0xf5,
  F7: 0xf7,
} as const;

// characters present in chips' key map (unshifted and shifted layers)
const PRINTABLE = new Set(
  '3WA4ZSE5RD6CFTX7YG8BHUV9IJ0MKON+PL-.:@,*;=/12Q' + '#wa$zse%rd&cftx\'yg(bhuv)ijmkonpl>[<]?!"q',
);

/** Convert text to key codes. Throws on a character the C64 keyboard cannot type. */
export function textToKeys(text: string): number[] {
  const codes: number[] = [];
  for (const ch of text) {
    if (ch === '\r' || ch === '\n') codes.push(KEY.RETURN);
    else if (ch === ' ') codes.push(KEY.SPACE);
    else if (ch === '£') codes.push('~'.charCodeAt(0));
    else if (PRINTABLE.has(ch)) codes.push(ch.charCodeAt(0));
    else throw new Error(`cannot type ${JSON.stringify(ch)} on the C64 keyboard`);
  }
  return codes;
}

// ---------------------------------------------------------------------------------------------
// Held keys (Machine.keyDown / keyUp): physical keys by their position in the keyboard matrix.

/**
 * The C64 keyboard matrix, one row per CIA 1 port A line (the bit a program clears in $DC00 to
 * select it), one entry per port B bit (the bit that reads 0 in $DC01 while the key is down).
 * Positions as in the KERNAL's keyboard decode table at $EB81 (index = line * 8 + bit, verified
 * against the ROM and by holding each key in the emulator, see machine.test.ts) and "Mapping the
 * Commodore 64" (S. Leemon, 1984), location 203 ($CB).
 */
const MATRIX_ROWS = [
  ['DEL', 'RETURN', 'CRSR_RIGHT', 'F7', 'F1', 'F3', 'F5', 'CRSR_DOWN'],
  ['3', 'W', 'A', '4', 'Z', 'S', 'E', 'SHIFT_LEFT'],
  ['5', 'R', 'D', '6', 'C', 'F', 'T', 'X'],
  ['7', 'Y', 'G', '8', 'B', 'H', 'U', 'V'],
  ['9', 'I', 'J', '0', 'M', 'K', 'O', 'N'],
  ['+', 'P', 'L', '-', '.', ':', '@', ','],
  ['POUND', '*', ';', 'HOME', 'SHIFT_RIGHT', '=', 'UP_ARROW', '/'],
  ['1', 'LEFT_ARROW', 'CTRL', '2', 'SPACE', 'CBM', 'Q', 'RUN_STOP'],
] as const;

/** A physical C64 key: a matrix position, or RESTORE (wired to the NMI line, not the matrix). */
export type C64Key = (typeof MATRIX_ROWS)[number][number] | 'RESTORE';

/** Matrix index of every key: line * 8 + port B bit; RESTORE is 64. */
export const KEY_MATRIX: Readonly<Record<C64Key, number>> = Object.freeze(
  Object.fromEntries([
    ...MATRIX_ROWS.flatMap((row, line) => row.map((k, bit) => [k, line * 8 + bit])),
    ['RESTORE', 64],
  ]) as Record<C64Key, number>,
);

/** All keys, in matrix order, RESTORE last. */
export const C64_KEYS = Object.keys(KEY_MATRIX) as C64Key[];

export function isC64Key(name: string): name is C64Key {
  return Object.prototype.hasOwnProperty.call(KEY_MATRIX, name);
}

/** A key and whether SHIFT must be held with it. */
export interface KeyChord {
  key: C64Key;
  shift: boolean;
}

// characters typed with SHIFT on the C64 (the KERNAL's shifted table at $EBC2)
const SHIFTED: Record<string, C64Key> = {
  '!': '1',
  '"': '2',
  '#': '3',
  $: '4',
  '%': '5',
  '&': '6',
  "'": '7',
  '(': '8',
  ')': '9',
  '<': ',',
  '>': '.',
  '?': '/',
  '[': ':',
  ']': ';',
};
// characters whose PETSCII code is another ASCII character: £ is $5C (ASCII \), ↑ $5E (^), ← $5F (_)
const UNSHIFTED_EXTRA: Record<string, C64Key> = {
  '£': 'POUND',
  '\\': 'POUND',
  '^': 'UP_ARROW',
  '↑': 'UP_ARROW',
  _: 'LEFT_ARROW',
  '←': 'LEFT_ARROW',
  ' ': 'SPACE',
};

/**
 * The C64 key for a typed character. As with typeText, the case is swapped: the C64 shows an
 * unshifted letter key as an upper-case letter, so 'a' is the A key and 'A' is SHIFT+A (a
 * graphics character in the default character set). Null if the C64 keyboard has no such key.
 */
export function charToChord(ch: string): KeyChord | null {
  if (/^[a-z]$/.test(ch)) return { key: ch.toUpperCase() as C64Key, shift: false };
  if (/^[A-Z]$/.test(ch)) return { key: ch as C64Key, shift: true };
  if (/^[0-9+\-*/=:;,.@]$/.test(ch)) return { key: ch as C64Key, shift: false };
  if (ch in SHIFTED) return { key: SHIFTED[ch]!, shift: true };
  if (ch in UNSHIFTED_EXTRA) return { key: UNSHIFTED_EXTRA[ch]!, shift: false };
  return null;
}
