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
