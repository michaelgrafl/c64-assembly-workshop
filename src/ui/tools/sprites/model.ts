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
import { pixelIn, shiftedIn, withPixelIn, type Direction, type Shape } from '../shared/bits';
import {
  INDENT,
  assemblePasted,
  formatByte,
  labelFor as labelOf,
  type ByteFormat,
} from '../shared/source';
import { CIA2_PORTS, VIC_REGS, vicBank, vicSeesCharRom } from '../shared/vic';

export { C64_COLOURS } from '../shared/colours';
export { inverted, type Direction } from '../shared/bits';
export type { ByteFormat } from '../shared/source';
export { CIA2_PORTS, VIC_REGS };

export const SPRITE_WIDTH = 24;
export const SPRITE_HEIGHT = 21;
/** The picture's bytes; a 64th byte only pads the block to the 64 a pointer counts in. */
export const SPRITE_BYTES = 63;

const SHAPE: Shape = { bytesPerRow: 3, rows: SPRITE_HEIGHT };

/** The 63 bytes of a sprite, 3 per row. */
export type SpriteData = ArrayLike<number>;

export function blankSprite(): number[] {
  return new Array<number>(SPRITE_BYTES).fill(0);
}

/** Pixels across in the mode: 24 hires pixels, or 12 double-wide multicolour ones. */
export function pixelsAcross(multicolour: boolean): number {
  return multicolour ? 12 : SPRITE_WIDTH;
}

/**
 * The value of a pixel: 0 or 1 in hires; 0-3 (the bit pair) in multicolour, with `x` counting
 * double-wide pixels (0-11).
 */
export function pixelAt(data: SpriteData, multicolour: boolean, x: number, y: number): number {
  return pixelIn(SHAPE, data, multicolour, x, y);
}

export function withPixel(
  data: SpriteData,
  multicolour: boolean,
  x: number,
  y: number,
  value: number,
): number[] {
  return withPixelIn(SHAPE, data, multicolour, x, y, value);
}

/**
 * The picture moved by one pixel (two bits in multicolour), wrapping round, so nothing is lost and
 * the opposite move undoes it.
 */
export function shifted(data: SpriteData, multicolour: boolean, dir: Direction): number[] {
  return shiftedIn(SHAPE, data, multicolour, dir);
}

/** A name the learner gave turned into a 64tass label: letters, digits and _, not starting with a digit. */
export function labelFor(name: string): string {
  return labelOf(name, 'sprite');
}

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
    const row = [0, 1, 2].map((i) => formatByte(data[y * 3 + i] ?? 0, format));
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
  if (!text.trim()) return { error: 'Paste the 63 bytes of a sprite first.' };
  const r = assemblePasted(text);
  if ('error' in r) return r;
  const { bytes } = r;
  if (bytes.length !== SPRITE_BYTES && bytes.length !== SPRITE_BYTES + 1) {
    return {
      error: `That is ${bytes.length} byte${bytes.length === 1 ? '' : 's'}; a sprite has 63 (or 64 with the padding byte).`,
    };
  }
  return { bytes: bytes.slice(0, SPRITE_BYTES), extra: bytes.length > SPRITE_BYTES };
}

// ---- the 8 sprites in the machine -------------------------------------------------------------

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
  const bank = vicBank(dd00, dd02);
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
   * The VIC-II reads the data address from the character ROM ($1000-$1FFF in banks 0 and 2), not
   * from the RAM the program stored to. The live view reads it as the VIC-II does (`readVic`), so
   * its picture is the ROM's bytes; the card says why (T-121).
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
      charRom: dataAddr !== null && vicSeesCharRom(dataAddr),
    };
  });
}

/** The pointers and the sprite data, as the VIC-II reads them. */
export interface SpriteMemory {
  /** Where the 8 pointers were read: `VideoMemory.pointers`. */
  at: number;
  pointers: Uint8Array;
  /** 63 bytes per data address the pointers name. */
  data: Map<number, Uint8Array>;
}

/**
 * Read the pointers and the data they name through `readVic` (memory as the VIC-II sees it: the
 * character ROM at $1000-$1FFF in banks 0 and 2, RAM under I/O and the ROMs in banks 2 and 3), so
 * the live view shows what the screen shows (T-121). Used by the tool with the worker's `readVic`
 * command and by the tests with `Machine.readVic`.
 */
export async function readSpriteMemory(
  mem: VideoMemory,
  readVic: (addr: number, length: number) => Promise<Uint8Array> | Uint8Array,
): Promise<SpriteMemory> {
  const pointers = await readVic(mem.pointers, 8);
  const addrs = [...new Set(Array.from(pointers, (p) => mem.bank + p * 64))];
  const blocks = await Promise.all(addrs.map((a) => readVic(a, SPRITE_BYTES)));
  return { at: mem.pointers, pointers, data: new Map(addrs.map((a, i) => [a, blocks[i]!])) };
}

// ---- colours ----------------------------------------------------------------------------------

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
