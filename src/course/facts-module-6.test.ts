// Facts that the lessons of module 6 state about the C64, checked against the emulator, its ROMs
// and the lesson programs (ADR-0003). Each block names the lessons that rely on it.
// References the lessons cite:
// - "Commodore 64 Programmer's Reference Guide" (Commodore, 1982), chapter 3, "Sprites": 24 x 21
//   pixels, 3 bytes per row, 63 bytes; the pointers in the last 8 bytes of screen memory
//   (2040-2047 with the screen at 1024), pointer x 64 is the data's address; 53269 ($D015) one bit
//   per sprite; 53287-53294 ($D027-$D02E) colours; 53248 + 2n / 53249 + 2n ($D000-$D00F) X and Y;
//   53264 ($D010) the most significant bit of each X. Every one of these is measured below in the
//   picture the emulator draws, so the lesson text does not rest on the book alone.
// - C. Bauer, "The MOS 6567/6569 video controller (VIC-II)" (vic-ii.txt, as cited in module 5),
//   section 3.4: the display window is lines 51 to 250 with RSEL=1 (measured in frame-budget.test.ts
//   and below).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_RUN,
  assembleProgram,
  spriteState,
  type ProgramRunner,
  type RunOptions,
} from '../checks';
import { nodeRunner } from '../checks/runner-node';
import { FIRST_VISIBLE_LINE, SCREEN_HEIGHT, SCREEN_WIDTH } from '../emulator/machine';
import { loadRoms } from '../emulator/roms-node';

let runner: ProgramRunner;
let chargen: Uint8Array;
beforeAll(async () => {
  runner = await nodeRunner();
  chargen = (await loadRoms()).chargen;
});

const DIRS = {
  '6.1': '6.1-a-sprite',
  '6.2': '6.2-the-ninth-bit',
  '6.3': '6.3-velocity',
  '6.4': '6.4-a-bouncing-ball',
} as const;
type Lesson = keyof typeof DIRS;

const lessonFile = (lesson: Lesson, file: string) =>
  readFileSync(new URL(`../../content/module-6/${DIRS[lesson]}/${file}`, import.meta.url), 'utf8');

/** The library files of a lesson's exercises. */
function library(lesson: Lesson | null): Record<string, string> {
  if (lesson === null || lesson === '6.1') return {};
  const files: Record<string, string> = { 'plot.asm': lessonFile(lesson, 'plot.asm') };
  if (lesson === '6.4') files['field.asm'] = lessonFile(lesson, 'field.asm');
  return files;
}

function build(source: string, lesson: Lesson | null = null) {
  const program = assembleProgram({ 'main.asm': source, ...library(lesson) }, 'main.asm', 0x0810);
  expect(program.diagnostics).toEqual([]);
  return program;
}

const FRAMES: RunOptions = { ...DEFAULT_RUN, stop: 'frames', frames: 5 };

/** Run a program for `frames` frames; the picture and memory at the end. */
function run(source: string, frames = 5, lesson: Lesson | null = null) {
  const r = runner.run(build(source, lesson).prg!, { ...FRAMES, frames });
  return { ...r, picture: runner.machine.framebufferIndexed() };
}

/** Raster line and picture column of a pixel of the frame: line = Y + 1 for a sprite's top row. */
const at = (picture: Uint8Array, x: number, line: number) =>
  picture[(line - FIRST_VISIBLE_LINE) * SCREEN_WIDTH + x]!;

/** Pixels of colour `c` in the picture, as a bounding box in picture columns and raster lines. */
function box(picture: Uint8Array, c: number) {
  let x0 = Infinity;
  let line0 = Infinity;
  let x1 = -1;
  let line1 = -1;
  let n = 0;
  for (let i = 0; i < picture.length; i++) {
    if (picture[i] !== c) continue;
    const x = i % SCREEN_WIDTH;
    const line = Math.floor(i / SCREEN_WIDTH) + FIRST_VISIBLE_LINE;
    [x0, x1, line0, line1] = [
      Math.min(x0, x),
      Math.max(x1, x),
      Math.min(line0, line),
      Math.max(line1, line),
    ];
    n++;
  }
  return { x0, x1, line0, line1, n };
}

const bytes = (b: readonly number[]) => `.byte ${b.join(',')}`;
/** A sprite's 64 bytes: the 8 x 8 ball of the lessons in the top-left corner. */
const BALL = [0x3c, 0x7e, 0xff, 0xff, 0xff, 0xff, 0x7e, 0x3c];
const ballData = () =>
  Array.from({ length: 64 }, (_, i) => (i < 24 && i % 3 === 0 ? BALL[i / 3]! : 0));
/** A sprite whose 24 x 21 pixels are all set. */
const SOLID = Array.from({ length: 64 }, (_, i) => (i < 63 ? 0xff : 0));
const BALL_PIXELS = BALL.reduce((n, b) => n + b.toString(2).replace(/0/g, '').length, 0);

/**
 * Show sprite `n` at X, Y in colour 7 (yellow) with `data` at $2000 (pointer $80) on a blue
 * background (6), with nothing else changed after boot. `extra` runs first.
 */
function showSprite(x: number, y: number, data: readonly number[] = ballData(), n = 0, extra = '') {
  return run(`
        * = $0810
        ${extra}
        lda #$80
        sta $07f8+${n}
        lda #7
        sta $d027+${n}
        lda #${x & 0xff}
        sta $d000+${2 * n}
        lda #${(x >> 8) << n}
        sta $d010
        lda #${y}
        sta $d001+${2 * n}
        lda #${1 << n}
        sta $d015
        rts
        * = $2000
        ${bytes(data)}
`).picture;
}

describe('a sprite (lesson 6.1)', () => {
  it('after boot: all sprites off, no 9th bits, not expanded, hires, in front; screen $0400, bank 0', () => {
    const m = run('* = $0810\nrts\n', 2).end.memory;
    expect(m[0xd015]).toBe(0);
    expect(m[0xd010]).toBe(0);
    expect(m[0xd017]).toBe(0); // expand Y
    expect(m[0xd01d]).toBe(0); // expand X
    expect(m[0xd01c]).toBe(0); // multicolour
    expect(m[0xd01b]).toBe(0); // priority: sprites in front of characters
    expect(m[0xd018]! >> 4).toBe(1); // screen at 1 x 1 KB = $0400
    expect(m[0xdd00]! & 3).toBe(3); // VIC-II bank 0 ($0000-$3FFF)
  });

  it('the Run program shows a white 8 x 8 square at X 176, Y 138, and it stays after the return', () => {
    const r = run(lessonFile('6.1', 'square.asm'), 3);
    expect(r.outcome).toBe('finished'); // the program returned; the run went on for 3 frames
    const s = spriteState(r.end.memory, 0);
    expect(s).toMatchObject({ on: true, x: 176, y: 138, colour: 1, pointer: 0x80, data: 0x2000 });
    const white = box(r.picture, 1);
    expect(white).toEqual({ x0: 176 + 8, x1: 176 + 15, line0: 139, line1: 146, n: 64 });
    // READY. is printed below RUN; the square is still drawn a few frames later
    runner.machine.runFrames(20);
    expect(box(runner.machine.framebufferIndexed(), 1).n).toBe(64);
  });

  it('63 bytes, 3 per row, 24 x 21 pixels; a 1 bit is the sprite colour', () => {
    const p = showSprite(100, 100, SOLID);
    expect(box(p, 7)).toEqual({ x0: 108, x1: 108 + 23, line0: 101, line1: 121, n: 24 * 21 });
    // the second row's first byte is the 4th byte of the data ($2003)
    const rows = Array.from({ length: 64 }, (_, i) => (i === 3 ? 0x80 : 0));
    expect(box(showSprite(100, 100, rows), 7)).toEqual({
      x0: 108,
      x1: 108,
      line0: 102,
      line1: 102,
      n: 1,
    });
  });

  it('the pointer x 64 is the data address; pointers are at $07F8 + n', () => {
    // pointer $81: the picture at $2040 (one pixel), not the solid one at $2000
    const p = run(`
        * = $0810
        lda #$81
        sta $07f8
        lda #7
        sta $d027
        lda #100
        sta $d000
        sta $d001
        lda #1
        sta $d015
        rts
        * = $2000
        ${bytes(SOLID)}
        ${bytes([0x80, ...Array(63).fill(0)])}
`).picture;
    expect(box(p, 7).n).toBe(1);
    // sprite 3: pointer $07FB, colour $D02A, X $D006, Y $D007, bit 3 of $D015 and $D010
    const three = showSprite(300, 120, ballData(), 3);
    expect(box(three, 7)).toMatchObject({ x0: 308, line0: 121, n: BALL_PIXELS });
    const m = runner.machine.read(0, 0x10000);
    expect(spriteState(m, 3)).toMatchObject({ on: true, x: 300, y: 120, colour: 7, data: 0x2000 });
    expect([m[0x07fb], m[0xd02a]! & 15, m[0xd006], m[0xd007], m[0xd015], m[0xd010]]).toEqual([
      0x80, 7, 44, 120, 8, 8,
    ]);
  });

  it('$D015 has one bit per sprite: %00000011 shows sprites 0 and 1 (the Make)', () => {
    const r = run(lessonFile('6.1', 'two-solution.asm'), 3);
    expect(box(r.picture, 1)).toMatchObject({ x0: 184, line0: 139, n: BALL_PIXELS });
    expect(box(r.picture, 7)).toMatchObject({ x0: 108, line0: 101, n: BALL_PIXELS });
  });

  it('in $1000-$1FFF the video chip sees the character ROM, not the RAM', () => {
    // RAM at $1000 is all 0, pointer $40 = $1000: the picture is the first bytes of the char ROM
    const p = run(`
        * = $0810
        lda #0
        ldx #63
clr     sta $1000,x
        dex
        bpl clr
        lda #$40
        sta $07f8
        lda #7
        sta $d027
        lda #100
        sta $d000
        sta $d001
        lda #1
        sta $d015
        rts
`).picture;
    expect(runner.machine.read(0x1000, 64).every((b) => b === 0)).toBe(true);
    const row0 = Array.from({ length: 24 }, (_, x) => (at(p, 108 + x, 101) === 7 ? 1 : 0));
    const want = [chargen[0]!, chargen[1]!, chargen[2]!].flatMap((b) =>
      Array.from({ length: 8 }, (_, i) => (b >> (7 - i)) & 1),
    );
    expect(want.some(Boolean)).toBe(true);
    expect(row0).toEqual(want);
  });

  it('sprites are drawn over the characters', () => {
    // a red solid block in row 1, column 1, and the ball on the same cell
    const p = showSprite(32, 58, ballData(), 0, 'lda #$a0\nsta $0429\nlda #2\nsta $d829');
    expect(box(p, 7).n).toBe(BALL_PIXELS);
    expect(box(p, 2).n).toBe(64 - BALL_PIXELS);
  });
});

describe('X and Y on the screen (lesson 6.2)', () => {
  it('X = 24 + 8 x column, Y = 50 + 8 x row: the sprite covers that cell exactly', () => {
    for (const [col, row] of [
      [0, 0],
      [1, 1],
      [19, 11],
      [38, 23],
      [39, 24],
    ] as const) {
      const cell = 0x0400 + row * 40 + col;
      const p = showSprite(
        24 + 8 * col,
        50 + 8 * row,
        SOLID.map((b, i) => (i < 24 && i % 3 === 0 ? b : 0)),
        0,
        `lda #$a0\nsta $${cell.toString(16)}\nlda #2\nsta $${(cell + 0xd400).toString(16)}`,
      );
      // the block is hidden under the 8 x 8 square, which sits where the block would be
      expect(box(p, 2).n, `cell ${col},${row}`).toBe(0);
      expect(box(p, 7), `cell ${col},${row}`).toEqual({
        x0: 32 + 8 * col,
        x1: 39 + 8 * col,
        line0: 51 + 8 * row,
        line1: 58 + 8 * row,
        n: 64,
      });
    }
  });

  it('the border hides sprites: a whole sprite shows from X 24 to 320 and Y 50 to 229', () => {
    const n = (x: number, y: number) => box(showSprite(x, y, SOLID), 7).n;
    const whole = 24 * 21;
    for (const [x, y] of [
      [24, 50],
      [320, 229],
      [24, 229],
      [320, 50],
    ]) {
      expect(n(x, y), `${x},${y}`).toBe(whole);
    }
    expect(n(23, 100)).toBe(whole - 21);
    expect(n(321, 100)).toBe(whole - 21);
    expect(n(100, 49)).toBe(whole - 24);
    expect(n(100, 230)).toBe(whole - 24);
    expect(n(10, 100)).toBe(10 * 21); // part of it: columns 24 to 33
    expect(n(0, 100)).toBe(0);
    expect(n(100, 20)).toBe(0);
  });

  it('the ball (8 x 8, top-left) shows whole from X 24 to 336 and Y 50 to 242; Y 249 is the last row', () => {
    const n = (x: number, y: number) => box(showSprite(x, y), 7).n;
    expect(n(24, 50)).toBe(BALL_PIXELS);
    expect(n(336, 242)).toBe(BALL_PIXELS);
    expect(n(337, 100)).toBeLessThan(BALL_PIXELS);
    expect(n(100, 243)).toBeLessThan(BALL_PIXELS);
    // a sprite at Y 249 shows its top row only, at Y 250 nothing: line 250 is the last of the text
    const top = (y: number) => box(showSprite(100, y, SOLID), 7);
    expect(top(249)).toMatchObject({ line0: 250, line1: 250, n: 24 });
    expect(top(250).n).toBe(0);
  });

  it('bit 8 of X is in $D010: X 255 and X 256 are one pixel apart; X 300 is 44 plus bit 8', () => {
    expect(box(showSprite(255, 100), 7).x0).toBe(255 + 8);
    expect(box(showSprite(256, 100), 7).x0).toBe(256 + 8);
    expect(box(showSprite(300, 100), 7).x0).toBe(300 + 8);
    const m = runner.machine.read(0xd000, 0x11);
    expect([m[0], m[0x10]]).toEqual([44, 1]);
    // X 343 is the last column of the text area (picture column 351)
    expect(box(showSprite(336, 100, SOLID), 7).x1).toBe(351);
  });

  it('the Run program crosses 255 to 256; without the store to $D010 the ball jumps behind the left border', () => {
    const across = lessonFile('6.2', 'across.asm');
    const good = run(across, 150, '6.2');
    expect(spriteState(good.end.memory, 0).x).toBe(336);
    expect([good.end.memory[0xd000], good.end.memory[0xd010]]).toEqual([80, 1]);
    const line = 'sta $d010       ; bit 0: bit 8 of sprite 0';
    expect(across.split('\n')[25]).toContain(line);
    const broken = across.replace(line, ';' + line);
    // one pixel after 255 the ball is at X 0, behind the border; it stops at X 80
    const atFrame = (frame: number) => spriteState(run(broken, frame, '6.2').end.memory, 0).x;
    expect(atFrame(57)).toBe(255);
    expect(atFrame(58)).toBe(0);
    expect(box(run(broken, 58, '6.2').picture, 1).n).toBe(0);
    expect(atFrame(150)).toBe(80);
  });
});

describe('velocity: minus in a byte (lesson 6.3)', () => {
  /** Run a few instructions, return A, the flags and $C000/$C001 at the rts. */
  function calc(code: string) {
    const r = runner.run(build(`* = $0810\n${code}\nrts\n`).prg!, DEFAULT_RUN);
    expect(r.outcome).toBe('returned');
    const { a, flags } = r.end.cpu;
    return {
      a,
      n: (flags >> 7) & 1,
      c: flags & 1,
      lo: r.end.memory[0xc000]!,
      hi: r.end.memory[0xc001]!,
    };
  }

  it('$FF + 1 = 0 with C set: -1 is $FF; adding $FE takes 2 away', () => {
    expect(calc('lda #$ff\nclc\nadc #1')).toMatchObject({ a: 0, c: 1 });
    expect(calc('lda #200\nclc\nadc #$fe')).toMatchObject({ a: 198, c: 1 });
    expect(calc('lda #200\nclc\nadc #$ff')).toMatchObject({ a: 199, c: 1 }); // review add-ff
  });

  it('bit 7 is the sign, and N copies it', () => {
    expect(calc('lda #$fe')).toMatchObject({ n: 1 });
    expect(calc('lda #$80')).toMatchObject({ n: 1 });
    expect(calc('lda #127')).toMatchObject({ n: 0 });
  });

  it('16 bits: $012C + $FFFE = $012A (300 - 2 = 298)', () => {
    const r = calc(`
        clc
        lda #$2c
        adc #$fe
        sta $c000
        lda #$01
        adc #$ff
        sta $c001`);
    expect([r.lo, r.hi]).toEqual([0x2a, 0x01]);
  });

  it('the Run ball goes behind the right border and comes back at the bottom left', () => {
    const fly = lessonFile('6.3', 'fly.asm');
    const whites = (frame: number) => box(run(fly, frame, '6.3').picture, 1);
    expect(whites(120).n).toBe(BALL_PIXELS); // X 336, the last place where all of it shows
    expect(whites(140).n).toBe(0);
    expect(whites(220).n).toBe(0); // about two seconds (100 frames) out of sight
    const back = whites(240); // after 237 moves: X 574 - 512 = 62, Y -17 + 256 = 239
    expect(back.n).toBe(BALL_PIXELS);
    expect([back.x0, back.line0]).toEqual([62 + 8, 239 + 1]);
  });

  it('0 - v turns the velocity round: 2 <-> $FE, and $0002 <-> $FFFE in two bytes', () => {
    expect(calc('sec\nlda #0\nsbc #2')).toMatchObject({ a: 0xfe });
    expect(calc('sec\nlda #0\nsbc #$fe')).toMatchObject({ a: 2 });
    expect(calc('sec\nlda #0\nsbc #1')).toMatchObject({ a: 0xff }); // recall "borrow"
    expect(calc('clc\nlda #200\nadc #100')).toMatchObject({ c: 1 }); // recall "carry-out"
    const neg = (lo: number, hi: number) =>
      calc(`
        sec
        lda #0
        sbc #${lo}
        sta $c000
        lda #0
        sbc #${hi}
        sta $c001`);
    expect(neg(2, 0)).toMatchObject({ lo: 0xfe, hi: 0xff });
    expect(neg(0xfe, 0xff)).toMatchObject({ lo: 2, hi: 0 });
    expect(neg(4, 0)).toMatchObject({ lo: 0xfc, hi: 0xff });
  });
});

describe('a bouncing ball (lesson 6.4)', () => {
  it('the ball is inside the walls from X 32 to 328 and Y 58 to 234, and touches them beyond', () => {
    const grey = (x: number, y: number) =>
      box(
        run(
          `
        * = $0810
        jsr field
        lda #$80
        sta $07f8
        lda #7
        sta $d027
        lda #${x & 0xff}
        sta $d000
        lda #${x >> 8}
        sta $d010
        lda #${y}
        sta $d001
        lda #1
        sta $d015
        rts
        .include "plot.asm"
        .include "field.asm"
        * = $2000
        ${bytes(ballData())}
`,
          5,
          '6.4',
        ).picture,
        15,
      ).n;
    const walls = grey(100, 100); // the ball well inside: every wall pixel shows
    for (const [x, y] of [
      [32, 58],
      [328, 58],
      [32, 234],
      [328, 234],
    ]) {
      expect(grey(x, y), `${x},${y}`).toBe(walls);
    }
    expect(grey(330, 100)).toBeLessThan(walls);
    expect(grey(30, 100)).toBeLessThan(walls);
    expect(grey(100, 56)).toBeLessThan(walls);
    expect(grey(100, 236)).toBeLessThan(walls);
    // the bottom wall, row 24, is lines 243 to 250; the ball at Y 234 is lines 235 to 242
    expect(50 + 8 * 24 + 1).toBe(243);
  });

  it('the project moves the sprite right after line 250, below the ball and the playfield', () => {
    const program = build(lessonFile('6.4', 'ball-solution.asm'), '6.4');
    const addr = program.labels.showball;
    expect(addr).toBeTypeOf('number');
    runner.run(program.prg!, { ...FRAMES, frames: 2 });
    const m = runner.machine;
    m.setBreakpoints([addr!]);
    const lines: number[] = [];
    for (let i = 0; i < 20; i++) {
      m.runFrames(2);
      lines.push(m.raster().line);
    }
    m.setBreakpoints([]);
    expect(Math.min(...lines)).toBeGreaterThanOrEqual(250);
    expect(Math.max(...lines)).toBeLessThanOrEqual(252);
  });

  it('moving a sprite while the beam draws it shows it in two places in that frame', () => {
    // The ball at Y 100 is drawn on lines 101-108. Each frame: X 100 at line 250, then X 140 once
    // the beam is on line 104, in the middle of the ball.
    const split = (midLine: number) =>
      run(
        `
        * = $0810
        sei
        lda #$80
        sta $07f8
        lda #7
        sta $d027
        lda #100
        sta $d001
        lda #1
        sta $d015
loop    lda $d012
        cmp #250
        bne loop
        lda #100
        sta $d000
mid     lda $d012
        cmp #${midLine}
        bne mid
        lda #140
        sta $d000
        jmp loop
        * = $2000
        ${bytes(SOLID.map((b, i) => (i < 24 && i % 3 === 0 ? b : 0)))}
`,
        10,
      ).picture;
    const xs = (p: Uint8Array) =>
      Array.from({ length: 8 }, (_, r) => {
        for (let x = 0; x < SCREEN_WIDTH; x++) if (at(p, x, 101 + r) === 7) return x;
        return null;
      });
    const torn = xs(split(104));
    expect(new Set(torn).size).toBe(2); // the top rows at one X, the rest at the other
    expect(torn[0]).toBe(108);
    expect(torn[7]).toBe(148);
    // moved before the beam gets there (line 60), the ball is whole, at X 140
    expect(xs(split(60))).toEqual(Array(8).fill(148));
    expect(SCREEN_HEIGHT).toBeGreaterThan(250 - FIRST_VISIBLE_LINE);
  });

  it('every plot.asm and field.asm of module 6 is the one of module 5', () => {
    const m5 = (f: string) =>
      readFileSync(new URL(`../../content/module-5/5.4-a-paddle/${f}`, import.meta.url), 'utf8');
    for (const lesson of ['6.2', '6.3', '6.4'] as const) {
      expect(lessonFile(lesson, 'plot.asm'), lesson).toBe(m5('plot.asm'));
    }
    expect(lessonFile('6.4', 'field.asm')).toBe(m5('field.asm'));
  });

  it('the ball picture of every module 6 program is the same 8 x 8 ball at $2000', () => {
    const files: [Lesson, string][] = [
      ['6.1', 'ball.asm'],
      ['6.1', 'two.asm'],
      ['6.2', 'across.asm'],
      ['6.3', 'fly.asm'],
      ['6.4', 'sides.asm'],
      ['6.4', 'ball-solution.asm'],
    ];
    for (const [lesson, f] of files) {
      const p = build(lessonFile(lesson, f), lesson === '6.1' ? null : lesson);
      const r = runner.run(p.prg!, { ...FRAMES, frames: 1 });
      expect([...r.end.memory.subarray(0x2000, 0x2040)], `${lesson} ${f}`).toEqual(ballData());
    }
  });
});
