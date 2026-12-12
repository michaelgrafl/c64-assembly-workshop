// The sprite editor's model (T-074): a sprite's 63 bytes, its pixels in hires and multicolour,
// the edits, the 64tass source the learner copies, reading pasted bytes back, and the 8 sprites as
// the VIC-II registers describe them. Pure TS, no DOM.
//
// References:
// - Sprite data layout, 21 rows of 3 bytes, the leftmost pixel in bit 7 of the row's first byte;
//   pointers in the last 8 bytes of screen RAM, data address = pointer x 64 within the VIC bank:
//   C64 Programmer's Reference Guide, chapter 3, "Sprites"; Christian Bauer, "The MOS 6567/6569
//   video controller (VIC-II) and its application in the Commodore 64", sections 3.8 and 3.8.1.
// - Multicolour sprites: pixels are bit pairs, 00 transparent, 01 sprite multicolour 0 ($D025),
//   10 the sprite's own colour ($D027-$D02E), 11 sprite multicolour 1 ($D026): Bauer 3.8.1 (the
//   table in "3.8.1. Memory access and display"). Verified in the emulator: model.test.ts.
// - The VIC bank from CIA 2 port A bits 0-1 (inverted), the screen from $D018 bits 4-7:
//   Bauer 2.4.2 and 3.2. Verified in the emulator: model.test.ts.
import { MNEMONICS, assemble } from '../../../assembler';

export const SPRITE_WIDTH = 24;
export const SPRITE_HEIGHT = 21;
/** The picture's bytes; a 64th byte only pads the block to the 64 a pointer counts in. */
export const SPRITE_BYTES = 63;

/** The 63 bytes of a sprite, 3 per row. */
export type SpriteData = ArrayLike<number>;

export function blankSprite(): number[] {
  return new Array<number>(SPRITE_BYTES).fill(0);
}

/** Pixels across in the mode: 24 hires pixels, or 12 double-wide multicolour ones. */
export function pixelsAcross(multicolour: boolean): number {
  return multicolour ? 12 : SPRITE_WIDTH;
}

/** Bits per pixel and where pixel `x` of a row sits: byte index in the row, shift within it. */
function place(multicolour: boolean, x: number): { byte: number; shift: number; mask: number } {
  const bits = multicolour ? 2 : 1;
  const bit = x * bits; // from the left of the 24-bit row
  return { byte: Math.floor(bit / 8), shift: 8 - bits - (bit % 8), mask: (1 << bits) - 1 };
}

/**
 * The value of a pixel: 0 or 1 in hires; 0-3 (the bit pair) in multicolour, with `x` counting
 * double-wide pixels (0-11).
 */
export function pixelAt(data: SpriteData, multicolour: boolean, x: number, y: number): number {
  const p = place(multicolour, x);
  return ((data[y * 3 + p.byte] ?? 0) >> p.shift) & p.mask;
}

export function withPixel(
  data: SpriteData,
  multicolour: boolean,
  x: number,
  y: number,
  value: number,
): number[] {
  const out = Array.from(data);
  const p = place(multicolour, x);
  const i = y * 3 + p.byte;
  out[i] = ((out[i]! & ~(p.mask << p.shift)) | ((value & p.mask) << p.shift)) & 0xff;
  return out;
}

/** Every bit flipped. In multicolour that swaps 00 with 11 and 01 with 10. */
export function inverted(data: SpriteData): number[] {
  return Array.from(data, (b) => ~b & 0xff);
}

export type Direction = 'left' | 'right' | 'up' | 'down';

/**
 * The picture moved by one pixel (two bits in multicolour), wrapping round, so nothing is lost and
 * the opposite move undoes it.
 */
export function shifted(data: SpriteData, multicolour: boolean, dir: Direction): number[] {
  const rows = Array.from({ length: SPRITE_HEIGHT }, (_, y) =>
    [0, 1, 2].map((i) => data[y * 3 + i] ?? 0),
  );
  if (dir === 'up') rows.push(rows.shift()!);
  else if (dir === 'down') rows.unshift(rows.pop()!);
  const bits = multicolour ? 2 : 1;
  const out: number[] = [];
  for (const r of rows) {
    let v = ((r[0] ?? 0) << 16) | ((r[1] ?? 0) << 8) | (r[2] ?? 0);
    if (dir === 'left') v = ((v << bits) | (v >>> (24 - bits))) & 0xffffff;
    else if (dir === 'right') v = ((v >>> bits) | (v << (24 - bits))) & 0xffffff;
    out.push((v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff);
  }
  return out;
}

/** A name the learner gave turned into a 64tass label: letters, digits and _, not starting with a digit. */
export function labelFor(name: string): string {
  const s = name
    .trim()
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!s) return 'sprite';
  if (/^[0-9]/.test(s)) return `sprite_${s}`;
  // a register or an instruction cannot be a label
  const lower = s.toLowerCase();
  if (['a', 'x', 'y'].includes(lower) || MNEMONICS.includes(lower)) {
    return `${s}_sprite`;
  }
  return s;
}

export type ByteFormat = 'binary' | 'hex';

const fmt = (b: number, f: ByteFormat) =>
  f === 'binary' ? '%' + b.toString(2).padStart(8, '0') : '$' + b.toString(16).padStart(2, '0');

const INDENT = '        ';

/**
 * The sprite as 64tass source: a comment, a label, 21 `.byte` lines of 3 bytes (one per row) and
 * the padding byte. In binary each row shows the picture, a 1 (or a bit pair) per pixel.
 */
export function spriteSource(
  name: string,
  data: SpriteData,
  multicolour: boolean,
  format: ByteFormat = 'binary',
): string {
  const label = labelFor(name);
  const lines = [
    multicolour
      ? `; sprite "${name.trim() || label}", multicolour: 01 = $D025, 10 = sprite colour, 11 = $D026`
      : `; sprite "${name.trim() || label}", hires: 1 = sprite colour, 0 = transparent`,
    '; 21 rows of 3 bytes and 1 byte to make 64. Its address must be a multiple of 64.',
    `${label}:`,
  ];
  for (let y = 0; y < SPRITE_HEIGHT; y++) {
    const row = [0, 1, 2].map((i) => fmt(data[y * 3 + i] ?? 0, format));
    lines.push(`${INDENT}.byte ${row.join(', ')}`);
  }
  lines.push(`${INDENT}.byte 0           ; padding: 64th byte`);
  return lines.join('\n') + '\n';
}

export type ParseResult = { bytes: number[]; extra: boolean } | { error: string };

/**
 * Bytes the learner pasted, to edit an existing sprite: 64tass source (`.byte` lines with labels
 * and comments, in any number format the assembler reads) or plain numbers. It must hold 63 or 64
 * bytes; a 64th is the padding and is dropped (`extra`).
 */
export function parseSpriteBytes(text: string): ParseResult {
  const trimmed = text.trim();
  if (!trimmed) return { error: 'Paste the 63 bytes of a sprite first.' };
  const hasDirective = /(^|\s)\.byte\b/i.test(trimmed);
  const source = hasDirective
    ? trimmed
    : trimmed
        .split('\n')
        .map((l) => l.replace(/;.*$/, '').trim())
        .filter((l) => l)
        .map((l) => `.byte ${l.split(/[\s,]+/).join(', ')}`)
        .join('\n');
  const r = assemble({ 'paste.asm': `* = $2000\n${source}\n` }, 'paste.asm');
  const error = r.diagnostics.find((d) => d.severity === 'error');
  if (error || !r.prg) {
    return { error: `Line ${(error?.line ?? 2) - 1}: ${error?.message ?? 'no bytes'}` };
  }
  const bytes = Array.from(r.prg.slice(2));
  if (bytes.length !== SPRITE_BYTES && bytes.length !== SPRITE_BYTES + 1) {
    return {
      error: `That is ${bytes.length} byte${bytes.length === 1 ? '' : 's'}; a sprite has 63 (or 64 with the padding byte).`,
    };
  }
  return { bytes: bytes.slice(0, SPRITE_BYTES), extra: bytes.length > SPRITE_BYTES };
}

// ---- the 8 sprites in the machine -------------------------------------------------------------

/** VIC-II registers $D000-$D02E. */
export const VIC_REGS = { addr: 0xd000, length: 0x2f } as const;
/** CIA 2 port A and its data direction register: $DD00 and $DD02 (the VIC bank). */
export const CIA2_PORTS = { addr: 0xdd00, length: 3 } as const;

export interface VideoMemory {
  /** Start of the 16 KB the VIC-II sees: $0000, $4000, $8000 or $C000. */
  bank: number;
  /** Screen RAM: the bank plus $D018 bits 4-7 times $400. */
  screen: number;
  /** The 8 sprite pointers: the last 8 bytes of the 1 KB of screen RAM. */
  pointers: number;
}

/**
 * Where the VIC-II reads screen RAM and sprite pointers. Port A bits 0-1 select the bank
 * inverted (%11 = bank 0); a bit set as an input in $DD02 reads as 1 (pulled up).
 */
export function videoMemory(d018: number, dd00: number, dd02: number): VideoMemory {
  const lines = ((dd00 & dd02) | (~dd02 & 0xff)) & 3;
  const bank = (3 - lines) * 0x4000;
  const screen = bank + ((d018 >> 4) & 0x0f) * 0x400;
  return { bank, screen, pointers: screen + 0x3f8 };
}

export interface LiveSprite {
  n: number;
  enabled: boolean;
  /** 0-511: $D000+2n plus 256 when bit n of $D010 is set. */
  x: number;
  y: number;
  /** $D027+n, low 4 bits. */
  colour: number;
  multicolour: boolean;
  expandX: boolean;
  expandY: boolean;
  /** Bit n of $D01B: behind the screen's foreground. */
  behind: boolean;
  /** The pointer byte, or null until it has been read. */
  pointer: number | null;
  /** pointer x 64 within the bank. */
  dataAddr: number | null;
  /**
   * Where the VIC-II does not see what the CPU sees at the data address: the character ROM in
   * banks 0 and 2 at $1000-$1FFF. The picture shows the CPU's view, which may differ.
   */
  charRom: boolean;
}

/** The 8 sprites from the registers $D000-$D02E, the pointers and the video memory. */
export function liveSprites(
  vic: ArrayLike<number>,
  pointers: ArrayLike<number> | null,
  mem: VideoMemory,
): LiveSprite[] {
  const bit = (reg: number, n: number) => ((vic[reg]! >> n) & 1) === 1;
  return Array.from({ length: 8 }, (_, n) => {
    const pointer = pointers ? pointers[n]! : null;
    const dataAddr = pointer === null ? null : mem.bank + pointer * 64;
    const inBank = dataAddr === null ? 0 : dataAddr - mem.bank;
    return {
      n,
      enabled: bit(0x15, n),
      x: vic[2 * n]! + (bit(0x10, n) ? 256 : 0),
      y: vic[2 * n + 1]!,
      colour: vic[0x27 + n]! & 0x0f,
      multicolour: bit(0x1c, n),
      expandX: bit(0x1d, n),
      expandY: bit(0x17, n),
      behind: bit(0x1b, n),
      pointer,
      dataAddr,
      charRom: (mem.bank === 0 || mem.bank === 0x8000) && inBank >= 0x1000 && inBank < 0x2000,
    };
  });
}

// ---- colours ----------------------------------------------------------------------------------

/**
 * The emulator's 16 colours as CSS (chips' palette; model.test.ts checks them against
 * `palette()`), so drawings look as they will on the C64 screen.
 */
export const C64_COLOURS: readonly string[] = [
  '#000000',
  '#ffffff',
  '#813338',
  '#75cec8',
  '#8e3c97',
  '#56ac4d',
  '#2e2c9b',
  '#edf171',
  '#8e5029',
  '#553800',
  '#c46c71',
  '#4a4a4a',
  '#7b7b7b',
  '#a9ff9f',
  '#706deb',
  '#b2b2b2',
];

/**
 * The four colour sources of a pixel, by its value: in hires 0 = transparent, 1 = the sprite's
 * colour; in multicolour by bit pair (Bauer 3.8.1).
 */
export interface SpriteColours {
  /** Transparent pixels show what is behind: here the background, $D021. */
  background: number;
  /** $D025, sprite multicolour 0: bit pair 01. */
  mc0: number;
  /** $D027+n, the sprite's own colour: hires 1, bit pair 10. */
  sprite: number;
  /** $D026, sprite multicolour 1: bit pair 11. */
  mc1: number;
}

/** The colour number a pixel value shows in. */
export function colourOf(value: number, multicolour: boolean, c: SpriteColours): number {
  if (!multicolour) return value ? c.sprite : c.background;
  return [c.background, c.mc0, c.sprite, c.mc1][value & 3]!;
}
