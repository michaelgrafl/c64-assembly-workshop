// Facts that the lessons of module 7 state about the C64, checked against the emulator, its ROMs
// and the lesson programs (ADR-0003). Each block names the lessons that rely on it.
// References the lessons cite:
// - "Mapping the Commodore 64" (Sheldon Leemon, 1984): 788-789 ($0314-$0315, the IRQ vector,
//   normally 59953 = $EA31); 53265 ($D011 bit 7: bit 8 of the raster compare), 53266 ($D012: read
//   the raster line, write the line to compare), 53273 ($D019, the interrupt flags, cleared by
//   writing a 1), 53274 ($D01A, the interrupt mask); 56333 ($DC0D, CIA 1 interrupt control).
//   Every one of these is measured below, so the lesson text does not rest on the book alone.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_RUN,
  assembleProgram,
  pictureLine,
  type ProgramRunner,
  type RunOptions,
} from '../checks';
import { nodeRunner } from '../checks/runner-node';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const DIRS = {
  '7.1': '7.1-interrupts',
  '7.2': '7.2-the-raster-interrupt',
  '7.3': '7.3-a-panel-and-a-playfield',
} as const;
type Lesson = keyof typeof DIRS;
const lessonFile = (lesson: Lesson, file: string) =>
  readFileSync(new URL(`../../content/module-7/${DIRS[lesson]}/${file}`, import.meta.url), 'utf8');
const module6 = (file: string) =>
  readFileSync(
    new URL(`../../content/module-6/6.4-a-bouncing-ball/${file}`, import.meta.url),
    'utf8',
  );

function build(source: string, lesson: Lesson | null = null) {
  const files: Record<string, string> = { 'main.asm': source };
  if (lesson === '7.3') {
    files['plot.asm'] = lessonFile('7.3', 'plot.asm');
    files['court.asm'] = lessonFile('7.3', 'court.asm');
  }
  const program = assembleProgram(files, 'main.asm', 0x0810);
  expect(program.diagnostics).toEqual([]);
  return program;
}

const FRAMES: RunOptions = { ...DEFAULT_RUN, stop: 'frames', frames: 5 };
const run = (source: string, frames: number, count: number[] = [], lesson: Lesson | null = null) =>
  runner.run(build(source, lesson).prg!, { ...FRAMES, frames }, { count, picture: true });

const bytes = (memory: Uint8Array, from: number, n: number) => [...memory.subarray(from, from + n)];

describe('interrupts and the vector (lesson 7.1)', () => {
  it('the CPU jumps through $FFFE to $FF48, which pushes A, X and Y and does jmp ($0314)', () => {
    const m = run('* = $0810\nrts\n', 2).end.memory;
    expect(bytes(m, 0xfffe, 2)).toEqual([0x48, 0xff]);
    // pha, txa, pha, tya, pha, tsx, lda $0104,x, and #$10, beq +3, jmp ($0316), jmp ($0314)
    expect(bytes(m, 0xff48, 19)).toEqual([
      0x48, 0x8a, 0x48, 0x98, 0x48, 0xba, 0xbd, 0x04, 0x01, 0x29, 0x10, 0xf0, 0x03, 0x6c, 0x16,
      0x03, 0x6c, 0x14, 0x03,
    ]);
  });

  it('$0314/$0315 hold $EA31 after boot; the handler there ends at $EA81 with pla tay pla tax pla rti', () => {
    const m = run('* = $0810\nrts\n', 2).end.memory;
    expect(bytes(m, 0x0314, 2)).toEqual([0x31, 0xea]);
    expect(bytes(m, 0xea81, 6)).toEqual([0x68, 0xa8, 0x68, 0xaa, 0x68, 0x40]);
  });

  it('the Run program: the handler at $0822 runs 60 times in 50 frames, after the program returned', () => {
    const p = build(lessonFile('7.1', 'tick.asm'));
    expect(p.labels.tick).toBe(0x0822);
    const r = runner.run(p.prg!, { ...FRAMES, frames: 50 }, { count: [0xea31] });
    expect(bytes(r.end.memory, 0x0314, 2)).toEqual([0x22, 0x08]);
    expect(r.end.memory[0xc000]).toBe(60);
    expect(r.executions.get(0xea31)).toBe(60); // the KERNAL's handler still runs each time
    // BASIC is back: READY. is on the screen twice (after boot and after the program).
    const screen = bytes(r.end.memory, 0x0400, 1000).join();
    expect(screen.split([18, 5, 1, 4, 25, 46].join()).length - 1).toBe(2);
  });

  it('on entry to a handler I is set, and the stack holds Y, X, A, then flags and the return address', () => {
    // The main program loops with A, X, Y = $11, $22, $33; the handler copies the stack and P.
    const r = run(
      `
        * = $0810
        sei
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        lda #$11
        ldx #$22
        ldy #$33
        cli
stay:   jmp stay
irq:    php
        pla
        sta $c000       ; the flags inside the handler
        tsx
        lda $0101,x
        sta $c001       ; Y
        lda $0102,x
        sta $c002       ; X
        lda $0103,x
        sta $c003       ; A
        lda $0104,x
        sta $c004       ; the flags the CPU pushed
        lda $0105,x
        sta $c005       ; return address, low
        lda $0106,x
        sta $c006       ; return address, high
        jmp $ea31
`,
      3,
    );
    const m = r.end.memory;
    expect(m[0xc000]! & 0x04).toBe(0x04); // I set in the handler
    expect(bytes(m, 0xc001, 3)).toEqual([0x33, 0x22, 0x11]);
    expect(m[0xc004]! & 0x04).toBe(0); // the interrupted program had I clear
    const back = m[0xc005]! | (m[0xc006]! << 8);
    expect(back).toBeGreaterThanOrEqual(0x0810);
    expect(back).toBeLessThan(0x0830); // inside the stay loop
  });

  it('sei keeps the handler out; the border of the Modify changes once per 60 interrupts', () => {
    const off = run(
      `
        * = $0810
        sei
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
stay:   jmp stay
irq:    inc $c000
        jmp $ea31
`,
      20,
    );
    expect(off.end.memory[0xc000]).toBe(0);
    const second = run(lessonFile('7.1', 'second.asm'), 110);
    expect(second.end.memory[0xd020]! & 15).toBe(0); // 14 -> 15 -> 0: two seconds
  });

  it('Reset puts $EA31 back: the vector is written by the KERNAL when it starts', () => {
    runner.run(build(lessonFile('7.1', 'tick.asm')).prg!, { ...FRAMES, frames: 5 });
    const m = runner.machine;
    expect([...m.readRam(0x0314, 2)]).toEqual([0x22, 0x08]);
    m.reset();
    m.runFrames(150);
    expect([...m.readRam(0x0314, 2)]).toEqual([0x31, 0xea]);
  });
});

describe('the raster interrupt (lesson 7.2)', () => {
  const SETUP = (line: number, handler: string, timerOff = true, clearFirst = true) => `
        * = $0810
        sei
        ${timerOff ? 'lda #%01111111\n        sta $dc0d\n        lda $dc0d' : ''}
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        lda #${line & 255}
        sta $d012
        lda $d011
        and #%01111111
        ${line > 255 ? 'ora #%10000000' : ''}
        sta $d011
        lda #%00000001
        sta $d01a
        ${clearFirst ? 'sta $d019' : ''}
        lda #0
        sta $c000
        sta $c001
        cli
stay:   jmp stay
irq:
${handler}
`;

  it('comes once per frame at the line written to $D012; the handler reads that line or the next', () => {
    for (const line of [60, 100, 180, 250]) {
      const r = run(
        SETUP(
          line,
          '        lda #1\n        sta $d019\n        lda $d012\n        sta $c001\n        inc $c000\n        jmp $ea81',
        ),
        20,
      );
      expect(r.end.memory[0xc000], `line ${line}`).toBeGreaterThanOrEqual(19);
      expect(r.end.memory[0xc000], `line ${line}`).toBeLessThanOrEqual(21);
      expect(r.end.memory[0xc001]! - line, `line ${line}`).toBeGreaterThanOrEqual(0);
      expect(r.end.memory[0xc001]! - line, `line ${line}`).toBeLessThanOrEqual(1);
    }
  });

  it('a raster request is already waiting when the setup enables it: without the store to $D019 the first interrupt comes at once, at another line', () => {
    // The handler keeps the line of its first run in $C002.
    const first =
      '        lda #1\n        sta $d019\n        lda $c000\n        bne seen\n        lda $d012\n        sta $c002\nseen:   inc $c000\n        jmp $ea81';
    const cleared = run(SETUP(100, first, true, true), 5).end.memory[0xc002]!;
    const waiting = run(SETUP(100, first, true, false), 5).end.memory[0xc002]!;
    expect([100, 101]).toContain(cleared);
    expect([100, 101]).not.toContain(waiting);
  });

  it('bit 7 of $D011 is bit 8 of the line: line 300 comes once per frame, and reads as 44', () => {
    const r = run(
      SETUP(
        300,
        '        lda #1\n        sta $d019\n        lda $d012\n        sta $c001\n        inc $c000\n        jmp $ea81',
      ),
      20,
    );
    expect(r.end.memory[0xc000]).toBeGreaterThanOrEqual(19);
    expect(r.end.memory[0xc000]).toBeLessThanOrEqual(21);
    expect([44, 45]).toContain(r.end.memory[0xc001]); // 300 - 256
  });

  it('without the write to $D019 the handler runs again at once, and the main program gets no time', () => {
    // The main loop counts in $C002/$C003; the handler does not say "seen".
    const main = (ack: boolean) =>
      SETUP(
        100,
        `${ack ? '        lda #1\n        sta $d019\n' : ''}        inc $c000\n        jmp $ea81`,
      ).replace(
        'stay:   jmp stay',
        'stay:   inc $c002\n        bne stay\n        inc $c003\n        jmp stay',
      );
    const good = run(main(true), 10).end.memory;
    const bad = run(main(false), 10).end.memory;
    const passes = (m: Uint8Array) => m[0xc002]! + 256 * m[0xc003]!;
    // Until the first interrupt, at line 100, both run alike; after it only the one that says
    // "seen" gets on: thousands of passes of the main loop against a standstill.
    expect(passes(good)).toBeGreaterThan(8 * passes(bad));
    const longer = run(main(false), 20).end.memory;
    expect(passes(longer)).toBe(passes(bad));
  });

  it('with the timer left on, the handler also runs at other lines; with $7F in $DC0D only at its line', () => {
    const handler = '        lda #1\n        sta $d019\n        inc $c000\n        jmp $ea81';
    const quiet = run(SETUP(100, handler, true), 50).end.memory[0xc000]!;
    const noisy = run(SETUP(100, handler, false), 50).end.memory[0xc000]!;
    expect(quiet).toBeGreaterThanOrEqual(49);
    expect(quiet).toBeLessThanOrEqual(51);
    // $EA81 does not read $DC0D, so the timer's request stays and the handler runs without end.
    expect(noisy).toBeGreaterThan(100);
  });

  it('the Run program: red from line 101 to line 180, twice per frame, the KERNAL once', () => {
    const p = build(lessonFile('7.2', 'split.asm'));
    const r = runner.run(
      p.prg!,
      { ...FRAMES, frames: 20 },
      { picture: true, count: [p.labels.split!, p.labels.lower!, 0xea31] },
    );
    expect(r.executions.get(p.labels.split!)).toBe(40);
    expect(r.executions.get(p.labels.lower!)).toBe(20);
    expect(r.executions.get(0xea31)).toBe(20);
    const line = (l: number) => pictureLine(r.end.picture!, l);
    expect(line(99)).toEqual({ border: [14], screen: 6 });
    for (const l of [103, 140, 178])
      expect(line(l), `line ${l}`).toEqual({ border: [2], screen: 2 });
    for (const l of [183, 200]) expect(line(l), `line ${l}`).toEqual({ border: [14], screen: 6 });
    // The change is on line 100 or 101 and on 180 to 182, never later (the lesson says "from 103").
    expect(line(102).border).toEqual([2]);
    expect(line(182).border).toEqual([14]);
    // BASIC still works under it: READY. twice.
    const screen = bytes(r.end.memory, 0x0400, 1000).join();
    expect(screen.split([18, 5, 1, 4, 25, 46].join()).length - 1).toBe(2);
  });

  it('the Run program without its two "seen" lines: the handler runs without end, so the top is red too', () => {
    const source = lessonFile('7.2', 'split.asm')
      .replace('split:  lda #%00000001', 'split:  ;lda #%00000001')
      .replace('        sta $d019       ; tell the VIC-II: seen', '        ;sta $d019');
    expect(source).not.toBe(lessonFile('7.2', 'split.asm'));
    const p = build(source);
    const r = runner.run(
      p.prg!,
      { ...FRAMES, frames: 20 },
      { picture: true, count: [p.labels.split!] },
    );
    expect(r.executions.get(p.labels.split!)).toBeGreaterThan(1000);
    const line = (l: number) => pictureLine(r.end.picture!, l);
    expect(line(60).border).toEqual([2]); // red above line 100 as well
    expect(line(120).border).toEqual([2]);
    expect(line(200).border).toEqual([14]);
  });

  it('the Make: three stripes; an interrupt at line 51, a bad line, changes colour by line 53', () => {
    const r = run(lessonFile('7.2', 'stripes-solution.asm'), 20);
    const line = (l: number) => pictureLine(r.end.picture!, l);
    for (const l of [53, 60, 116]) expect(line(l), `line ${l}`).toEqual({ border: [2], screen: 2 });
    for (const l of [120, 150, 182])
      expect(line(l), `line ${l}`).toEqual({ border: [1], screen: 1 });
    for (const l of [186, 250, 280, 20, 49]) expect(line(l).border, `line ${l}`).toEqual([5]);
  });
});

describe('a panel and a playfield (lesson 7.3)', () => {
  it('row r of the screen is raster lines 51 + 8r to 58 + 8r: the wall row 3 starts at line 75', () => {
    // White solid blocks on row 3 only, on a black screen with a black border.
    const r = run(
      `
        * = $0810
        lda #0
        sta $d020
        sta $d021
        jsr clear
        lda #1
        sta $02
        lda #$a0
        ldy #3
        ldx #0
row:    jsr plot
        inx
        cpx #40
        bne row
stay:   jmp stay
        .include "plot.asm"
`,
      4,
      [],
      '7.3',
    );
    const line = (l: number) => pictureLine(r.end.picture!, l).screen;
    expect([74, 75, 82, 83].map(line)).toEqual([0, 1, 1, 0]);
  });

  it('court draws rows 3 and 24 and the sides between, and leaves rows 0 to 2 empty', () => {
    const r = run(
      '* = $0810\n jsr court\nstay: jmp stay\n .include "plot.asm"\n .include "court.asm"\n',
      4,
      [],
      '7.3',
    );
    const cell = (row: number, col: number) => r.end.memory[0x0400 + row * 40 + col];
    for (let col = 0; col < 40; col++) {
      for (const row of [0, 1, 2]) expect(cell(row, col)).toBe(0x20);
      expect(cell(3, col)).toBe(0xa0);
      expect(cell(24, col)).toBe(0xa0);
    }
    for (let row = 4; row < 24; row++) {
      expect([cell(row, 0), cell(row, 1), cell(row, 38), cell(row, 39)]).toEqual([
        0xa0, 0x20, 0x20, 0xa0,
      ]);
    }
    expect(lessonFile('7.3', 'plot.asm')).toBe(module6('plot.asm'));
  });

  it('the Run program: the panel is black to line 74, the playfield blue; tick runs once per frame', () => {
    const p = build(lessonFile('7.3', 'panel.asm'), '7.3');
    const r = runner.run(
      p.prg!,
      { ...FRAMES, frames: 60 },
      { picture: true, count: [p.labels.tick!, p.labels.frame!] },
    );
    expect(r.executions.get(p.labels.tick!)).toBe(59);
    expect(r.executions.get(p.labels.frame!)).toBe(118);
    const line = (l: number) => pictureLine(r.end.picture!, l).screen;
    expect([52, 60, 73, 74].map(line)).toEqual([0, 0, 0, 0]);
    expect(line(75)).toBe(15); // the wall: light grey blocks hide the change
    expect(line(150)).toBe(6);
  });

  it('the ball of the Make turns at Y 82 and 234 and X 32 and 328, and bounce 10 comes at frame 250', () => {
    const p = build(lessonFile('7.3', 'bounces-solution.asm'), '7.3');
    const seen = { minX: 999, maxX: 0, minY: 999, maxY: 0 };
    let ten = 0;
    runner.run(
      p.prg!,
      { ...FRAMES, frames: 295 },
      {
        sample: (frame, state) => {
          const m = state().memory;
          const x = m[0xc010]! + 256 * m[0xc011]!;
          const y = m[0xc012]!;
          seen.minX = Math.min(seen.minX, x);
          seen.maxX = Math.max(seen.maxX, x);
          seen.minY = Math.min(seen.minY, y);
          seen.maxY = Math.max(seen.maxY, y);
          if (!ten && m[0xc020] === 0x10) ten = frame;
          return false;
        },
      },
    );
    expect(seen).toEqual({ minX: 32, maxX: 328, minY: 82, maxY: 234 });
    expect(ten).toBe(250);
  });

  it('a sed in the handler does not reach the interrupted program (rti restores its flags), but stays on in the handler', () => {
    // The main loop adds 1 to 9 in binary, again and again; the handler adds 1 to 9 after sed.
    const main = (cld: boolean) => `
        * = $0810
        sei
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        cli
loop:   clc
        lda #9
        adc #1
        sta $c000
        jmp loop
irq:    sed
        ${cld ? 'cld' : 'nop'}
        clc
        lda #9
        adc #1
        sta $c001
        cld
        jmp $ea31
`;
    const left = run(main(false), 5).end.memory;
    expect(left[0xc000]).toBe(0x0a); // the main program still adds in binary
    expect(left[0xc001]).toBe(0x10); // the handler, after sed, in decimal
    expect(run(main(true), 5).end.memory[0xc001]).toBe(0x0a);
  });

  it('the CPU does not clear D when it takes an interrupt', () => {
    const r = run(
      `
        * = $0810
        sei
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        sed
        cli
stay:   jmp stay
irq:    php
        pla
        sta $c000
        cld
        jmp $ea31
`,
      3,
    );
    expect(r.end.memory[0xc000]! & 0x08).toBe(0x08);
  });
});
