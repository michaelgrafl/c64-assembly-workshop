// Text encodings for `.text` and character constants such as 'a'.
//
// These follow 64tass when run with `-a` (`--ascii`), the mode its manual recommends for ASCII and
// UTF-8 sources. Source: 64tass v1.60 reference manual, "Default translation and escape
// sequences", tables "Built-in Unicode to PETSCII translation table" (encoding "none") and
// "Built-in Unicode to PETSCII screen code translation table" (encoding "screen"),
// https://tass64.sourceforge.net/#translate-unicode-none and #translate-unicode-screen.
//
// In the C64's default (upper case/graphics) character set, screen codes $01-$1a show A-Z and $41
// shows a graphics symbol (https://sta.c64.org/cbm64scr.html), so lower-case source text gives
// capital letters on screen and capitals give graphics; hence the "uppercase-text" warning.
//
// Only the printable ASCII part of those tables (plus £ π ← ↑) is supported. 64tass also maps
// box-drawing glyphs and `{name}` escape sequences; we reject those with an error instead.

export type Encoding = 'none' | 'screen';

export const ENCODINGS: readonly Encoding[] = ['none', 'screen'];

const EXTRA: Record<Encoding, Record<string, number>> = {
  none: { '[': 0x5b, ']': 0x5d, '£': 0x5c, 'π': 0xff, '←': 0x5f, '↑': 0x5e },
  screen: { '@': 0x00, '[': 0x1b, ']': 0x1d, '£': 0x1c, 'π': 0x5e, '←': 0x1f, '↑': 0x1e },
};

/** The byte for one character, or null when the encoding has no mapping for it. */
export function encodeChar(ch: string, enc: Encoding): number | null {
  const extra = EXTRA[enc][ch];
  if (extra !== undefined) return extra;
  const u = ch.codePointAt(0) ?? -1;
  if (ch.length !== 1) return null;
  if (enc === 'none') {
    if (u >= 0x20 && u <= 0x40) return u; //          space ! " # ... 0-9 ... ? @
    if (u >= 0x41 && u <= 0x5a) return u - 0x41 + 0xc1; // A-Z -> $c1-$da
    if (u >= 0x61 && u <= 0x7a) return u - 0x61 + 0x41; // a-z -> $41-$5a
    return null;
  }
  if (u >= 0x20 && u <= 0x3f) return u; //            space ! " # ... 0-9 ... ?
  if (u >= 0x41 && u <= 0x5a) return u; //            A-Z -> $41-$5a
  if (u >= 0x61 && u <= 0x7a) return u - 0x61 + 0x01; // a-z -> $01-$1a
  return null;
}

export function hasUppercase(text: string): boolean {
  return /[A-Z]/.test(text);
}
