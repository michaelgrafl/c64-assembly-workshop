// The sprite editor's model against the assembler and the emulator (T-074): what the tool
// generates assembles, and a sprite drawn in the tool shows on the C64 screen pixel for pixel, in
// hires and multicolour; the live view reads the registers and pointers as the VIC-II uses them.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble } from '../../../assembler';
import { createMachine, palette, SCREEN_WIDTH, type Machine } from '../../../emulator';
import { loadRoms } from '../../../emulator/roms-node';
import { bootToReady, launch, launchPlan } from '../../../runtime/launch';
import {
  C64_COLOURS,
  CIA2_PORTS,
  SPRITE_HEIGHT,
  VIC_REGS,
  blankSprite,
  colourOf,
  inverted,
  labelFor,
  liveSprites,
  parseSpriteBytes,
  pixelAt,
  pixelsAcross,
  readSpriteMemory,
  shifted,
  spriteSource,
  videoMemory,
  withPixel,
  type SpriteColours,
  type SpriteData,
} from './model';

/** A test picture with every corner set, a diagonal and a mark that tells left from right. */
function picture(multicolour: boolean): number[] {
  const w = pixelsAcross(multicolour);
  let d = blankSprite();
  const value = (x: number, y: number) => (multicolour ? ((x + y) % 3) + 1 : 1);
  const set = (x: number, y: number) => (d = withPixel(d, multicolour, x, y, value(x, y)));
  set(0, 0);
  set(w - 1, 0);
  set(0, SPRITE_HEIGHT - 1);
  set(w - 1, SPRITE_HEIGHT - 1);
  for (let y = 0; y < SPRITE_HEIGHT; y++) set(Math.floor((y * (w - 1)) / (SPRITE_HEIGHT - 1)), y);
  for (let x = 1; x < 5; x++) set(x, 2);
  for (let y = 3; y < 8; y++) set(1, y);
  return d;
}

describe('pixels and bytes', () => {
  it('hires: one bit per pixel, the leftmost in bit 7 of the row’s first byte', () => {
    let d = withPixel(blankSprite(), false, 0, 0, 1);
    d = withPixel(d, false, 23, 0, 1);
    d = withPixel(d, false, 8, 20, 1);
    expect(d.slice(0, 3)).toEqual([0x80, 0x00, 0x01]);
    expect(d.slice(60, 63)).toEqual([0x00, 0x80, 0x00]);
    expect(pixelAt(d, false, 8, 20)).toBe(1);
    expect(pixelAt(withPixel(d, false, 8, 20, 0), false, 8, 20)).toBe(0);
  });

  it('multicolour: a bit pair per double-wide pixel, 12 across', () => {
    let d = withPixel(blankSprite(), true, 0, 0, 1); // %01......
    d = withPixel(d, true, 3, 0, 2); // %......10
    d = withPixel(d, true, 11, 0, 3); // last pair of byte 2
    expect(d.slice(0, 3)).toEqual([0x42, 0x00, 0x03]);
    expect([0, 3, 11].map((x) => pixelAt(d, true, x, 0))).toEqual([1, 2, 3]);
    // the same bytes in hires: each pair is two pixels
    expect(pixelAt(d, false, 1, 0)).toBe(1);
    expect(pixelAt(d, false, 6, 0)).toBe(1);
    expect(pixelAt(d, false, 7, 0)).toBe(0);
  });

  it('invert flips every bit; in multicolour 00↔11 and 01↔10', () => {
    const d = withPixel(blankSprite(), true, 0, 0, 1);
    const i = inverted(d);
    expect(i[0]).toBe(0xbf);
    expect(pixelAt(i, true, 0, 0)).toBe(2);
    expect(pixelAt(i, true, 1, 0)).toBe(3);
    expect(inverted(i)).toEqual(d);
  });

  it('shift wraps round, and the opposite shift undoes it', () => {
    for (const mc of [false, true]) {
      const d = picture(mc);
      for (const [a, b] of [
        ['left', 'right'],
        ['up', 'down'],
      ] as const) {
        expect(shifted(shifted(d, mc, a), mc, b)).toEqual(d);
      }
      const w = pixelsAcross(mc);
      const left = shifted(d, mc, 'left');
      const down = shifted(d, mc, 'down');
      for (let y = 0; y < SPRITE_HEIGHT; y++) {
        for (let x = 0; x < w; x++) {
          expect(pixelAt(left, mc, x, y)).toBe(pixelAt(d, mc, (x + 1) % w, y));
          expect(pixelAt(down, mc, x, (y + 1) % SPRITE_HEIGHT)).toBe(pixelAt(d, mc, x, y));
        }
      }
    }
  });

  it('labels are 64tass identifiers', () => {
    expect(labelFor('ball')).toBe('ball');
    expect(labelFor('  my ball! ')).toBe('my_ball');
    expect(labelFor('2nd')).toBe('sprite_2nd');
    expect(labelFor('***')).toBe('sprite');
    expect(labelFor('x')).toBe('x_sprite');
    expect(labelFor('LDA')).toBe('LDA_sprite');
  });
});

describe('the source the tool generates', () => {
  for (const mc of [false, true]) {
    for (const format of ['binary', 'hex'] as const) {
      it(`assembles to the 63 bytes and the padding byte (${mc ? 'multicolour' : 'hires'}, ${format})`, () => {
        const d = picture(mc);
        const src = spriteSource('the ball', d, mc, format);
        const r = assemble({ 'main.asm': `* = $2000\n${src}` }, 'main.asm');
        expect(r.diagnostics).toEqual([]);
        expect(Array.from(r.prg!.slice(2))).toEqual([...d, 0]);
        expect(r.labels['the_ball']).toBe(0x2000);
        expect(src.split('\n').filter((l) => l.includes('.byte'))).toHaveLength(22);
      });
    }
  }

  // The real 64tass, as in src/assembler/tass64.test.ts (built by scripts/build-64tass.sh).
  const tass = fileURLToPath(new URL('../../../../.toolchain/64tass/bin/64tass', import.meta.url));
  it.skipIf(!existsSync(tass))('64tass assembles it to the same bytes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sprite-'));
    try {
      for (const mc of [false, true]) {
        const d = picture(mc);
        writeFileSync(join(dir, 'main.asm'), `* = $2000\n${spriteSource('ball', d, mc)}`);
        const run = spawnSync(tass, [
          '-a',
          '--quiet',
          join(dir, 'main.asm'),
          '-o',
          join(dir, 'o.prg'),
        ]);
        expect(run.status, String(run.stderr)).toBe(0);
        expect(Array.from(readFileSync(join(dir, 'o.prg')))).toEqual([0x00, 0x20, ...d, 0]);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('pasted back, it gives the same bytes', () => {
    const d = picture(true);
    expect(parseSpriteBytes(spriteSource('x', d, true))).toEqual({ bytes: d, extra: true });
    expect(parseSpriteBytes(spriteSource('x', d, false, 'hex'))).toEqual({ bytes: d, extra: true });
  });

  it('reads plain numbers and other number formats', () => {
    const d = picture(false);
    expect(parseSpriteBytes(d.join(', '))).toEqual({ bytes: d, extra: false });
    const lines = Array.from({ length: 21 }, (_, y) => d.slice(y * 3, y * 3 + 3).join(' '));
    expect(parseSpriteBytes(lines.join('\n'))).toEqual({ bytes: d, extra: false });
    const mixed = `sprite:\n  .byte ${d.map((b, i) => (i % 2 ? `$${b.toString(16)}` : `%${b.toString(2)}`)).join(',')}`;
    expect(parseSpriteBytes(mixed)).toEqual({ bytes: d, extra: false });
  });

  it('says what is wrong with other text', () => {
    expect(parseSpriteBytes('')).toEqual({ error: expect.stringContaining('63 bytes') });
    expect(parseSpriteBytes('1, 2, 3')).toEqual({ error: expect.stringContaining('3 bytes') });
    expect(parseSpriteBytes('.byte 300')).toHaveProperty('error');
  });
});

// ---- in the emulator ----------------------------------------------------------------------------

let m: Machine;
let boot: ReturnType<Machine['snapshot']>;
beforeAll(async () => {
  m = await createMachine(await loadRoms());
  bootToReady(m);
  boot = m.snapshot();
});

const COLOURS: SpriteColours = { background: 0, mc0: 2, sprite: 1, mc1: 7 };
const X = 100;
const Y = 150;

/** Run a program that shows the sprite, return the frame (colour indexes). */
function show(setup: string[], data: SpriteData, mc: boolean, at = '$2000'): Uint8Array {
  const src = ['* = $0810', ...setup, 'rts', `* = ${at}`, spriteSource('drawn', data, mc)].join(
    '\n',
  );
  const r = assemble({ 'main.asm': src }, 'main.asm');
  expect(r.diagnostics).toEqual([]);
  m.restore(boot);
  launch(m, r.prg!, launchPlan(r)!);
  m.runFrames(30);
  return m.framebufferIndexed();
}

function standardSetup(mc: boolean, pointer = 0x80, screen = 0x0400): string[] {
  const p = (screen + 0x3f8).toString(16);
  return [
    `lda #$${pointer.toString(16)}`,
    `sta $${p}`, // pointer of sprite 0
    'lda #1',
    'sta $d015', // enable sprite 0
    `lda #${X}`,
    'sta $d000',
    `lda #${Y}`,
    'sta $d001',
    'lda #0',
    'sta $d010',
    'sta $d017',
    'sta $d01d',
    `sta $d021`, // background black
    `lda #${mc ? 1 : 0}`,
    'sta $d01c',
    `lda #${COLOURS.sprite}`,
    'sta $d027',
    `lda #${COLOURS.mc0}`,
    'sta $d025',
    `lda #${COLOURS.mc1}`,
    'sta $d026',
  ];
}

/** The 24 x 21 area of the frame that holds the sprite, found by its corners. */
function cropped(fb: Uint8Array): number[][] {
  const sprite = new Set([COLOURS.sprite, COLOURS.mc0, COLOURS.mc1]);
  let x0 = Infinity;
  let y0 = Infinity;
  for (let i = 0; i < fb.length; i++) {
    if (!sprite.has(fb[i]!)) continue;
    x0 = Math.min(x0, i % SCREEN_WIDTH);
    y0 = Math.min(y0, Math.floor(i / SCREEN_WIDTH));
  }
  return Array.from({ length: SPRITE_HEIGHT }, (_, y) =>
    Array.from({ length: 24 }, (_, x) => fb[(y0 + y) * SCREEN_WIDTH + x0 + x]!),
  );
}

function expected(data: SpriteData, mc: boolean): number[][] {
  return Array.from({ length: SPRITE_HEIGHT }, (_, y) =>
    Array.from({ length: 24 }, (_, x) =>
      colourOf(pixelAt(data, mc, mc ? x >> 1 : x, y), mc, COLOURS),
    ),
  );
}

describe('a drawn sprite on the C64 screen', () => {
  it('hires: the frame shows the drawn pixels in the sprite colour ($D027)', () => {
    const d = picture(false);
    const fb = show(standardSetup(false), d, false);
    expect(cropped(fb)).toEqual(expected(d, false));
  });

  it('multicolour: 01 = $D025, 10 = $D027, 11 = $D026, 00 = background, double wide', () => {
    const d = picture(true);
    // the picture uses all three pairs
    const used = new Set<number>();
    for (let y = 0; y < SPRITE_HEIGHT; y++)
      for (let x = 0; x < 12; x++) used.add(pixelAt(d, true, x, y));
    expect(used).toEqual(new Set([0, 1, 2, 3]));
    const fb = show(standardSetup(true), d, true);
    expect(cropped(fb)).toEqual(expected(d, true));
  });

  it('the palette the tool draws with is the emulator’s', async () => {
    const pal = await palette();
    const css = pal.map(
      (c) => '#' + Array.from(c.slice(0, 3), (b) => b.toString(16).padStart(2, '0')).join(''),
    );
    expect(C64_COLOURS).toEqual(css);
  });
});

describe('the live view reads what the VIC-II uses', () => {
  /** What the worker would send: the registers, the ports, then the pointers and data they name. */
  function live() {
    const vic = m.read(VIC_REGS.addr, VIC_REGS.length);
    const cia = m.read(CIA2_PORTS.addr, CIA2_PORTS.length);
    const mem = videoMemory(vic[0x18]!, cia[0]!, cia[2]!);
    const sprites = liveSprites(vic, m.read(mem.pointers, 8), mem);
    return { mem, sprites };
  }

  it('default screen at $0400: pointers at $07F8-$07FF, pointer x 64 = data address', () => {
    const d = picture(false);
    show(
      [...standardSetup(false, 0x81), 'lda #1', 'sta $d010', 'lda #4', 'sta $d017'],
      d,
      false,
      '$2040',
    );
    const { mem, sprites } = live();
    expect(mem).toEqual({ bank: 0, screen: 0x0400, pointers: 0x07f8 });
    const s = sprites[0]!;
    expect(s).toMatchObject({
      enabled: true,
      x: X + 256,
      y: Y,
      colour: COLOURS.sprite,
      multicolour: false,
      expandY: false,
      pointer: 0x81,
      dataAddr: 0x2040,
      charRom: false,
    });
    expect(sprites[2]!.expandY).toBe(true);
    expect(sprites.slice(1).every((t) => !t.enabled)).toBe(true);
    expect(Array.from(m.read(s.dataAddr!, 63))).toEqual(d);
  });

  it('bank 1 and screen $4400: the pointers move with $DD00 and $D018', () => {
    const d = picture(true);
    const setup = [
      'lda $dd00',
      'and #%11111100',
      'ora #%00000010', // bank 1: $4000-$7FFF
      'sta $dd00',
      'lda #%00010100', // screen at +$0400, characters at +$1000
      'sta $d018',
      ...standardSetup(true, 0x20, 0x4400), // $4000 + $20 x 64 = $4800
    ];
    const fb = show(setup, d, true, '$4800');
    expect(cropped(fb)).toEqual(expected(d, true)); // the VIC-II shows it from there
    const { mem, sprites } = live();
    expect(mem).toEqual({ bank: 0x4000, screen: 0x4400, pointers: 0x47f8 });
    expect(sprites[0]).toMatchObject({ enabled: true, multicolour: true, dataAddr: 0x4800 });
    expect(Array.from(m.read(sprites[0]!.dataAddr!, 63))).toEqual(d);
  });

  it('an input line of port A reads as 1: bank 0', () => {
    expect(videoMemory(0x15, 0x00, 0x3c).bank).toBe(0); // both bank bits inputs
    expect(videoMemory(0x15, 0x00, 0x3f).bank).toBe(0xc000);
    expect(videoMemory(0x15, 0x01, 0x3f).bank).toBe(0x8000);
  });

  it('marks data where the VIC-II sees the character ROM', () => {
    const mem = videoMemory(0x15, 0x03, 0x3f);
    const vic = new Uint8Array(0x2f);
    expect(liveSprites(vic, [0x40, 0x7f, 0x80, 0, 0, 0, 0, 0], mem).map((s) => s.charRom)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  /**
   * What the live view shows (T-121): the registers as the CPU reads them (the worker's status),
   * the pointers and the data through `readVic`, as the tool asks the worker for them.
   */
  async function liveVic() {
    const vic = m.read(VIC_REGS.addr, VIC_REGS.length);
    const cia = m.read(CIA2_PORTS.addr, CIA2_PORTS.length);
    const mem = videoMemory(vic[0x18]!, cia[0]!, cia[2]!);
    const read = await readSpriteMemory(mem, (a, l) => m.readVic(a, l));
    const sprites = liveSprites(vic, read.pointers, mem);
    return { mem, sprites, data: (n: number) => read.data.get(sprites[n]!.dataAddr!)! };
  }

  /** Where sprite 0 at X, Y lands in the frame: found from a picture with all four corners. */
  function spriteOrigin(): { x0: number; y0: number } {
    const fb = show(standardSetup(false), picture(false), false);
    let x0 = Infinity;
    let y0 = Infinity;
    for (let i = 0; i < fb.length; i++) {
      if (fb[i] !== COLOURS.sprite) continue;
      x0 = Math.min(x0, i % SCREEN_WIDTH);
      y0 = Math.min(y0, Math.floor(i / SCREEN_WIDTH));
    }
    return { x0, y0 };
  }
  const at = (fb: Uint8Array, o: { x0: number; y0: number }) =>
    Array.from({ length: SPRITE_HEIGHT }, (_, y) =>
      Array.from({ length: 24 }, (_, x) => fb[(o.y0 + y) * SCREEN_WIDTH + o.x0 + x]!),
    );

  it('data at $1000 in bank 0: the frame and the live picture show the character ROM', async () => {
    const o = spriteOrigin();
    const d = picture(false); // the program stores this at $1000 (RAM)
    const fb = show(standardSetup(false, 0x40), d, false, '$1000');
    const { sprites, data } = await liveVic();
    expect(sprites[0]).toMatchObject({ enabled: true, pointer: 0x40, dataAddr: 0x1000 });
    expect(sprites[0]!.charRom).toBe(true);
    expect(Array.from(m.read(0x1000, 63))).toEqual(d); // the CPU sees the program's bytes
    const rom = readFileSync(
      fileURLToPath(new URL('../../../../roms/chargen-901225-01.bin', import.meta.url)),
    );
    expect(Array.from(data(0))).toEqual(Array.from(rom.subarray(0, 63))); // the live view: ROM
    expect(at(fb, o)).toEqual(expected(data(0), false)); // and the frame shows the same
    expect(at(fb, o)).not.toEqual(expected(d, false));
  });

  it('data at $E000 in bank 3: the frame and the live picture show the RAM under the KERNAL', async () => {
    const o = spriteOrigin();
    const d = picture(false);
    const setup = [
      // copy the picture from $2000 to $E000: a store there writes the RAM under the KERNAL
      'ldx #62',
      'copy: lda $2000,x',
      'sta $e000,x',
      'dex',
      'bpl copy',
      // a blank screen at $C400 (screen code 0 everywhere, its 8 bytes at $C000 zero)
      'lda #0',
      'ldx #0',
      'clear: sta $c000,x',
      'sta $c100,x',
      'sta $c200,x',
      'sta $c300,x',
      'sta $c400,x',
      'sta $c500,x',
      'sta $c600,x',
      'sta $c700,x',
      'inx',
      'bne clear',
      'lda $dd00',
      'and #%11111100', // bank 3: $C000-$FFFF
      'sta $dd00',
      'lda #%00010000', // screen at +$0400, characters at +$0000
      'sta $d018',
      ...standardSetup(false, 0x80, 0xc400), // $C000 + $80 x 64 = $E000
    ];
    const fb = show(setup, d, false);
    const { mem, sprites, data } = await liveVic();
    expect(mem).toEqual({ bank: 0xc000, screen: 0xc400, pointers: 0xc7f8 });
    expect(sprites[0]).toMatchObject({ enabled: true, dataAddr: 0xe000, charRom: false });
    expect(Array.from(m.read(0xe000, 63))).not.toEqual(d); // the CPU reads the KERNAL there
    expect(Array.from(data(0))).toEqual(d); // the live view: the RAM, as the VIC-II reads it
    expect(at(fb, o)).toEqual(expected(d, false));
  });
});
