// The character-set editor's model against the assembler and the emulator (T-075): what the tool
// generates assembles (with our assembler and the real 64tass) and reads back; characters drawn in
// the tool show on the C64 screen pixel for pixel, in hires and multicolour text mode; $D018 and
// the VIC bank give the set's address, and the VIC-II reads the character ROM's two sets where
// the model says.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble } from '../../../assembler';
import { createMachine, SCREEN_WIDTH, type Machine } from '../../../emulator';
import { loadRoms } from '../../../emulator/roms-node';
import { bootToReady, launch, launchPlan } from '../../../runtime/launch';
import { CIA2_PORTS, VIC_REGS } from '../shared/vic';
import {
  CHAR_SIZE,
  ROM_SETS,
  blankChar,
  charAcross,
  charColourOf,
  charIn,
  charLabel,
  charPixel,
  charsetAddress,
  charsetSource,
  liveCharset,
  parseCharBytes,
  shiftedChar,
  withCharPixel,
  type CharColours,
  type EditedChar,
} from './model';

/** A test character: corners, a diagonal and a mark that tells left from right. */
function picture(mc: boolean): number[] {
  const w = charAcross(mc);
  let d = blankChar();
  const value = (x: number, y: number) => (mc ? ((x + y) % 3) + 1 : 1);
  const set = (x: number, y: number) => (d = withCharPixel(d, mc, x, y, value(x, y)));
  set(0, 0);
  set(w - 1, 0);
  set(0, 7);
  set(w - 1, 7);
  for (let y = 0; y < 8; y++) set(Math.floor((y * (w - 1)) / 7), y);
  set(1, 2);
  set(1, 3);
  return d;
}

describe('pixels and bytes', () => {
  it('hires: one byte per row, the leftmost pixel in bit 7', () => {
    let d = withCharPixel(blankChar(), false, 0, 0, 1);
    d = withCharPixel(d, false, 7, 7, 1);
    d = withCharPixel(d, false, 3, 4, 1);
    expect(d).toEqual([0x80, 0, 0, 0, 0x10, 0, 0, 0x01]);
    expect(charPixel(d, false, 3, 4)).toBe(1);
  });

  it('multicolour: a bit pair per double-wide pixel, 4 across', () => {
    let d = withCharPixel(blankChar(), true, 0, 0, 1);
    d = withCharPixel(d, true, 1, 0, 2);
    d = withCharPixel(d, true, 3, 0, 3);
    expect(d[0]).toBe(0b01_10_00_11);
    expect([0, 1, 2, 3].map((x) => charPixel(d, true, x, 0))).toEqual([1, 2, 0, 3]);
  });

  it('shift wraps round, and the opposite shift undoes it', () => {
    for (const mc of [false, true]) {
      const d = picture(mc);
      expect(shiftedChar(shiftedChar(d, mc, 'left'), mc, 'right')).toEqual(d);
      expect(shiftedChar(shiftedChar(d, mc, 'up'), mc, 'down')).toEqual(d);
      const w = charAcross(mc);
      const left = shiftedChar(d, mc, 'left');
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < w; x++)
          expect(charPixel(left, mc, x, y)).toBe(charPixel(d, mc, (x + 1) % w, y));
    }
  });

  it('labels: the set’s name and the screen code in hex', () => {
    expect(charLabel('bricks', 0x40)).toBe('bricks_40');
    expect(charLabel('', 7)).toBe('chars_07');
    expect(charLabel('x', 255)).toBe('x_chars_ff');
  });
});

const SET: EditedChar[] = [
  { code: 0x41, multicolour: true, bytes: picture(true) },
  { code: 0x40, multicolour: false, bytes: picture(false) },
  { code: 0xff, multicolour: false, bytes: [1, 2, 3, 4, 5, 6, 7, 8] },
];

describe('the source the tool generates', () => {
  for (const format of ['binary', 'hex'] as const) {
    it(`assembles to 8 bytes per character, by screen code (${format})`, () => {
      const src = charsetSource('bricks', SET, format);
      const r = assemble({ 'main.asm': `* = $3200\n${src}` }, 'main.asm');
      expect(r.diagnostics).toEqual([]);
      expect(Array.from(r.prg!.slice(2))).toEqual([
        ...picture(false),
        ...picture(true),
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
      ]);
      expect(r.labels).toMatchObject({ bricks_40: 0x3200, bricks_41: 0x3208, bricks_ff: 0x3210 });
      expect(src).toContain('; screen code $40 (64), hires');
      expect(src).toContain('; screen code $41 (65), multicolour');
      expect(src.split('\n').filter((l) => l.includes('.byte'))).toHaveLength(24);
    });
  }

  const tass = fileURLToPath(new URL('../../../../.toolchain/64tass/bin/64tass', import.meta.url));
  it.skipIf(!existsSync(tass))('64tass assembles it to the same bytes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'charset-'));
    try {
      const src = `* = $3200\n${charsetSource('bricks', SET)}`;
      writeFileSync(join(dir, 'main.asm'), src);
      const run = spawnSync(tass, [
        '-a',
        '--quiet',
        join(dir, 'main.asm'),
        '-o',
        join(dir, 'o.prg'),
      ]);
      expect(run.status, String(run.stderr)).toBe(0);
      const ours = assemble({ 'main.asm': src }, 'main.asm');
      expect(Array.from(readFileSync(join(dir, 'o.prg')))).toEqual(Array.from(ours.prg!));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('pasted back, it gives the same characters, codes and modes', () => {
    for (const format of ['binary', 'hex'] as const) {
      const r = parseCharBytes(charsetSource('bricks', SET, format), 0);
      expect(r).toEqual({ chars: [...SET].sort((a, b) => a.code - b.code) });
    }
  });

  it('a label ending in the screen code in hex is enough', () => {
    const r = parseCharBytes('ball_51:\n.byte 1,2,3,4,5,6,7,8\nwall_a0: .byte 0,0,0,0,0,0,0,9', 0);
    expect(r).toEqual({
      chars: [
        { code: 0x51, multicolour: false, bytes: [1, 2, 3, 4, 5, 6, 7, 8] },
        { code: 0xa0, multicolour: false, bytes: [0, 0, 0, 0, 0, 0, 0, 9] },
      ],
    });
  });

  it('plain bytes go to the given screen code and the ones after it', () => {
    const r = parseCharBytes('$ff,1,2,3,4,5,6,7\n8 9 10 11 12 13 14 15', 0x20);
    expect(r).toEqual({
      chars: [
        { code: 0x20, multicolour: false, bytes: [255, 1, 2, 3, 4, 5, 6, 7] },
        { code: 0x21, multicolour: false, bytes: [8, 9, 10, 11, 12, 13, 14, 15] },
      ],
    });
  });

  it('says what is wrong with other text, with the learner’s line numbers', () => {
    expect(parseCharBytes('', 0)).toHaveProperty('error');
    expect(parseCharBytes('1, 2, 3', 0)).toEqual({ error: expect.stringContaining('3 bytes') });
    expect(parseCharBytes('1,2,3,4,5,6,7,8', 0xff)).toEqual({ chars: expect.any(Array) });
    expect(parseCharBytes('1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16', 0xff)).toEqual({
      error: expect.stringContaining('past $FF'),
    });
    const short = '; screen code $40\n.byte 1,2,3\n; screen code $41\n.byte 1,2,3,4,5,6,7,8';
    expect(parseCharBytes(short, 0)).toEqual({
      error: 'Screen code $40 has 3 bytes; a character has 8.',
    });
    const bad = '; screen code $40\n.byte 1,2,3,4,5,6,7,8\n; screen code $41\n.byte 300';
    expect(parseCharBytes(bad, 0)).toEqual({ error: expect.stringMatching(/^Line 4:/) });
  });
});

// ---- in the emulator ----------------------------------------------------------------------------

let m: Machine;
let boot: ReturnType<Machine['snapshot']>;
let chargen: Uint8Array;
beforeAll(async () => {
  const roms = await loadRoms();
  chargen = roms.chargen;
  m = await createMachine(roms);
  bootToReady(m);
  boot = m.snapshot();
});

const BORDER = 14;
const ROW = 20;

/** Run a program, return the frame (colour indexes). */
function run(lines: string[]): Uint8Array {
  const src = ['* = $0810', `lda #${BORDER}`, 'sta $d020', ...lines].join('\n');
  const r = assemble({ 'main.asm': src }, 'main.asm');
  expect(r.diagnostics).toEqual([]);
  m.restore(boot);
  launch(m, r.prg!, launchPlan(r)!);
  m.runFrames(30);
  return m.framebufferIndexed();
}

/** The 8 x 8 pixels of screen cell (col, ROW): the display window starts where the border ends. */
function cell(fb: Uint8Array, col: number): number[][] {
  let x0 = Infinity;
  let y0 = Infinity;
  for (let i = 0; i < fb.length; i++) {
    if (fb[i] === BORDER) continue;
    x0 = Math.min(x0, i % SCREEN_WIDTH);
    y0 = Math.min(y0, Math.floor(i / SCREEN_WIDTH));
  }
  return Array.from({ length: CHAR_SIZE }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => fb[(y0 + ROW * 8 + y) * SCREEN_WIDTH + x0 + col * 8 + x]!),
  );
}

function expected(data: readonly number[], mc: boolean, c: CharColours): number[][] {
  return Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) =>
      charColourOf(charPixel(data, mc, mc ? x >> 1 : x, y), mc, c),
    ),
  );
}

/** Put screen code `code` with colour RAM `colour` in cell (col, ROW). */
const poke = (col: number, code: number, colour: number) => {
  const at = ROW * 40 + col;
  return [
    `lda #${code}`,
    `sta $${(0x0400 + at).toString(16)}`,
    `lda #${colour}`,
    `sta $${(0xd800 + at).toString(16)}`,
  ];
};

describe('characters drawn in the tool on the C64 screen', () => {
  const colours = { background: 0, bg1: 2, bg2: 11, cell: 13 };
  const setColours = ['lda #0', 'sta $d021', 'lda #2', 'sta $d022', 'lda #11', 'sta $d023'];

  it('hires: the cell shows the drawn pixels in its colour RAM colour on $D021', () => {
    const src = charsetSource('drawn', SET.slice(0, 2));
    const fb = run([
      'lda #%00011100', // screen $0400, characters $3000
      'sta $d018',
      ...setColours,
      ...poke(5, 0x40, 1),
      ...poke(6, 0x41, 7),
      'rts',
      '* = $3000 + $40 * 8',
      src,
    ]);
    expect(cell(fb, 5)).toEqual(expected(picture(false), false, { ...colours, cell: 1 }));
    // multicolour text mode is off: the multicolour character shows its bits as hires pixels
    expect(cell(fb, 6)).toEqual(expected(picture(true), false, { ...colours, cell: 7 }));
  });

  it('multicolour ($D016 bit 4): 00 = $D021, 01 = $D022, 10 = $D023, 11 = colour RAM bits 0-2', () => {
    const d = picture(true);
    const used = new Set(Array.from({ length: 32 }, (_, i) => charPixel(d, true, i % 4, i >> 2)));
    expect(used).toEqual(new Set([0, 1, 2, 3]));
    const fb = run([
      'lda #%00011100',
      'sta $d018',
      'lda $d016',
      'ora #%00010000',
      'sta $d016',
      ...setColours,
      ...poke(5, 0x41, 8 + 5), // bit 3 set: multicolour, 11 = colour 5
      ...poke(6, 0x41, 3), // bit 3 clear: hires in colour 3
      'rts',
      '* = $3000 + $40 * 8',
      charsetSource('drawn', SET.slice(0, 2)),
    ]);
    expect(cell(fb, 5)).toEqual(expected(d, true, { ...colours, cell: 13 }));
    expect(cell(fb, 6)).toEqual(expected(d, false, { ...colours, cell: 3 }));
  });
});

describe('where the VIC-II reads its characters', () => {
  function live() {
    const vic = m.read(VIC_REGS.addr, VIC_REGS.length);
    const cia = m.read(CIA2_PORTS.addr, CIA2_PORTS.length);
    return liveCharset(vic, cia[0]!, cia[2]!);
  }
  const mark = [0x81, 0x42, 0x24, 0x18, 0x18, 0x24, 0x42, 0x81];
  const byteLines = (b: number[]) => b.map((v) => `.byte ${v}`);

  // $D018 bits 1-3 (and the bank), a set in RAM: the frame shows the bytes at address + code * 8.
  const cases: [string, number, number, number][] = [
    // [what, $DD00 bank bits, $D018, expected address]
    ['$D018 = $12, bank 0', 3, 0x12, 0x0800],
    ['$D018 = $18, bank 0', 3, 0x18, 0x2000],
    ['$D018 = $1A, bank 0', 3, 0x1a, 0x2800],
    ['$D018 = $1C, bank 0', 3, 0x1c, 0x3000],
    ['$D018 = $1E, bank 0', 3, 0x1e, 0x3800],
    ['$D018 = $14, bank 1: RAM, not the ROM', 2, 0x14, 0x5000],
    ['$D018 = $10, bank 1', 2, 0x10, 0x4000],
  ];
  for (const [what, bankBits, d018, addr] of cases) {
    it(`${what}: characters at $${addr.toString(16)}`, () => {
      const bank = (3 - bankBits) * 0x4000;
      const screen = bank + 0x400; // $D018 bits 4-7 = 1 in every case
      const code = 0xf0; // clear of the program at $0810 and the screen
      const at = ROW * 40 + 5;
      const fb = run([
        'lda $dd00',
        'and #%11111100',
        `ora #${bankBits}`,
        'sta $dd00',
        `lda #${d018}`,
        'sta $d018',
        'lda #0',
        'sta $d021',
        `lda #${code}`,
        `sta $${(screen + at).toString(16)}`,
        'lda #1',
        `sta $${(0xd800 + at).toString(16)}`,
        'rts',
        `* = $${(addr + code * 8).toString(16)}`,
        ...byteLines(mark),
      ]);
      expect(charsetAddress(d018, bank)).toBe(addr);
      expect(live()).toMatchObject({ bank, addr, rom: null });
      expect(cell(fb, 5)).toEqual(
        expected(mark, false, { background: 0, bg1: 0, bg2: 0, cell: 1 }),
      );
    });
  }

  // The character ROM: $1000 (or $9000 in bank 2) is its upper case and graphics set, $1800 the
  // lower and upper case set. Screen code 1 is "A" in the first and "a" in the second.
  const romCases: [string, number, number, number][] = [
    ['$D018 = $14, bank 0: $1000', 3, 0x14, 0],
    ['$D018 = $16, bank 0: $1800', 3, 0x16, 1],
    ['$D018 = $14, bank 2: $9000', 1, 0x14, 0],
  ];
  for (const [what, bankBits, d018, set] of romCases) {
    it(`${what} is the character ROM's ${ROM_SETS[set]!.name.toLowerCase()} set`, () => {
      const bank = (3 - bankBits) * 0x4000;
      const at = ROW * 40 + 5;
      const fb = run([
        'lda $dd00',
        'and #%11111100',
        `ora #${bankBits}`,
        'sta $dd00',
        `lda #${d018}`,
        'sta $d018',
        'lda #0',
        'sta $d021',
        'lda #1',
        `sta $${(bank + 0x400 + at).toString(16)}`,
        `sta $${(0xd800 + at).toString(16)}`,
        'rts',
      ]);
      const l = live();
      expect(l.rom).toBe(ROM_SETS[set]);
      const shape = charIn(chargen, 1, ROM_SETS[set]!.offset);
      expect(cell(fb, 5)).toEqual(
        expected(shape, false, { background: 0, bg1: 0, bg2: 0, cell: 1 }),
      );
      // what the tool reads for the live view: readVic at the set's address
      expect(Array.from(m.readVic(l.addr + 8, 8))).toEqual(shape);
    });
  }

  it('readVic: the character ROM in banks 0 and 2, RAM everywhere else', () => {
    expect(Array.from(m.readVic(0x1000, 0x1000))).toEqual(Array.from(chargen));
    expect(Array.from(m.readVic(0x9000, 0x1000))).toEqual(Array.from(chargen));
    for (const a of [0x0000, 0x5000, 0xa000, 0xd000, 0xd800, 0xe000, 0xf000]) {
      expect(Array.from(m.readVic(a, 0x800))).toEqual(Array.from(m.readRam(a, 0x800)));
    }
    // the CPU sees I/O at $D000; the VIC-II never does
    expect(Array.from(m.read(0xd000, 0x2f))).not.toEqual(Array.from(m.readVic(0xd000, 0x2f)));
  });

  it('$D016 bit 4 and the colours $D021-$D023', () => {
    const vic = new Uint8Array(0x2f);
    vic[0x16] = 0xd8;
    vic[0x18] = 0x15;
    vic[0x21] = 0xf6;
    vic[0x22] = 0x02;
    vic[0x23] = 0x0b;
    expect(liveCharset(vic, 0x03, 0x3f)).toEqual({
      bank: 0,
      addr: 0x1000,
      rom: ROM_SETS[0],
      multicolour: true,
      background: 6,
      bg1: 2,
      bg2: 11,
    });
  });
});
