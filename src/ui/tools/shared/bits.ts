// Pictures stored as the VIC-II reads them (T-074, T-075): rows of bytes, the leftmost pixel in bit
// 7 of a row's first byte; in multicolour a pixel is a bit pair and double wide. A sprite is 21
// rows of 3 bytes, a character 8 rows of 1 byte. Pure TS, shared by the sprite and character-set
// editors.
//
// References: C64 Programmer's Reference Guide, chapter 3 ("Sprites", "Programmable characters");
// Bauer, "The MOS 6567/6569 video controller (VIC-II)", 3.7.3 (text modes) and 3.8.1 (sprites).

/** The shape of a picture: bytes per row and rows. */
export interface Shape {
  bytesPerRow: number;
  rows: number;
}

/** Pixels across: 8 per byte in hires, 4 double-wide ones in multicolour. */
export function across(shape: Shape, multicolour: boolean): number {
  return shape.bytesPerRow * (multicolour ? 4 : 8);
}

/** Where pixel `x` of a row sits: byte in the row, shift within it, mask of its bits. */
function place(multicolour: boolean, x: number): { byte: number; shift: number; mask: number } {
  const bits = multicolour ? 2 : 1;
  const bit = x * bits; // from the left of the row
  return { byte: Math.floor(bit / 8), shift: 8 - bits - (bit % 8), mask: (1 << bits) - 1 };
}

/** The value of a pixel: 0 or 1 in hires; 0-3 (the bit pair) in multicolour. */
export function pixelIn(
  shape: Shape,
  data: ArrayLike<number>,
  multicolour: boolean,
  x: number,
  y: number,
): number {
  const p = place(multicolour, x);
  return ((data[y * shape.bytesPerRow + p.byte] ?? 0) >> p.shift) & p.mask;
}

export function withPixelIn(
  shape: Shape,
  data: ArrayLike<number>,
  multicolour: boolean,
  x: number,
  y: number,
  value: number,
): number[] {
  const out = Array.from(data);
  const p = place(multicolour, x);
  const i = y * shape.bytesPerRow + p.byte;
  out[i] = ((out[i]! & ~(p.mask << p.shift)) | ((value & p.mask) << p.shift)) & 0xff;
  return out;
}

/** Every bit flipped. In multicolour that swaps 00 with 11 and 01 with 10. */
export function inverted(data: ArrayLike<number>): number[] {
  return Array.from(data, (b) => ~b & 0xff);
}

export type Direction = 'left' | 'right' | 'up' | 'down';

/**
 * The picture moved by one pixel (two bits in multicolour), wrapping round, so nothing is lost and
 * the opposite move undoes it.
 */
export function shiftedIn(
  shape: Shape,
  data: ArrayLike<number>,
  multicolour: boolean,
  dir: Direction,
): number[] {
  const n = shape.bytesPerRow;
  const width = n * 8;
  const rows = Array.from({ length: shape.rows }, (_, y) =>
    Array.from({ length: n }, (_, i) => data[y * n + i] ?? 0),
  );
  if (dir === 'up') rows.push(rows.shift()!);
  else if (dir === 'down') rows.unshift(rows.pop()!);
  const bits = multicolour ? 2 : 1;
  const out: number[] = [];
  for (const r of rows) {
    // at most 24 bits, so 32-bit integer operations are exact
    let v = r.reduce((acc, b) => (acc << 8) | b, 0);
    const full = (1 << width) - 1;
    if (dir === 'left') v = ((v << bits) | (v >>> (width - bits))) & full;
    else if (dir === 'right') v = ((v >>> bits) | (v << (width - bits))) & full;
    for (let i = n - 1; i >= 0; i--) out.push((v >>> (i * 8)) & 0xff);
  }
  return out;
}
