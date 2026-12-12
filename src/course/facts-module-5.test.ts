// Facts that the lessons of module 5 state about the C64, checked against the emulator, its ROMs
// and the lesson programs (ADR-0003). Each block names the lessons that rely on it.
// References the lessons cite (opened via fetch for T-082):
// - C. Bauer, "The MOS 6567/6569 video controller (VIC-II) and its application in the Commodore
//   64" (https://www.zimmers.net/cbmpics/cbm/c64/vic-ii.txt): section 2.2, φ2 is "985.248 kHz
//   (PAL models)"; section 3.4, the 6569 has 312 lines of 63 cycles, and with RSEL=1 the display
//   window's first line is 51 ($33) and its last 250 ($fa); section 3.2, "Bit 7 in register $d011
//   (RST8) is bit 8 of register $d012".
// - S. Leemon, "Mapping the Commodore 64" (1984; archive.org OCR text,
//   https://archive.org/stream/Compute_s_Mapping_the_Commodore_64/Compute_s_Mapping_the_Commodore_64_djvu.txt):
//   p. 174, "Controller Port 2 is read from CIA #1 Data Port A" and "if the switch is pressed, the
//   corresponding bit will read 0"; p. 176, 56320 bits 0-4 joystick 2 up, down, left, right, fire;
//   p. 174, the keys are "a matrix of eight rows by eight columns" on CIA #1 ports A and B; p. 227,
//   GETIN at 65508 "gets one character from the keyboard buffer" and "depends on the IRQ interrupt
//   routine to read the keyboard"; p. 219, the IRQ comes "every 1/60 second" and calls the
//   keyboard scan; p. 220, SCNKEY at 60039 ($EA87), jump table entry 65439 ($FF9F).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble } from '../assembler';
import {
  DEFAULT_RUN,
  JOYSTICK_BITS,
  assembleProgram,
  type InputHold,
  type ProgramRunner,
  type RunOptions,
} from '../checks';
import { nodeRunner } from '../checks/runner-node';
import { CPU_HZ, CYCLES_PER_FRAME } from '../emulator/machine';
import type { C64Key } from '../emulator/keyboard';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const DIRS = {
  '5.1': '5.1-the-frame-loop',
  '5.2': '5.2-the-joystick',
  '5.3': '5.3-the-keyboard',
  '5.4': '5.4-a-paddle',
} as const;
type Lesson = keyof typeof DIRS;

const lessonFile = (lesson: Lesson, file: string) =>
  readFileSync(new URL(`../../content/module-5/${DIRS[lesson]}/${file}`, import.meta.url), 'utf8');
const module4 = (file: string) =>
  readFileSync(
    new URL(`../../content/module-4/4.5-plot-and-a-playfield/${file}`, import.meta.url),
    'utf8',
  );

const FRAMES: RunOptions = { ...DEFAULT_RUN, stop: 'frames', frames: 50 };

/** The library files of a lesson, as the exercise gives them. */
function library(lesson: Lesson): Record<string, string> {
  const files: Record<string, string> = { 'plot.asm': lessonFile(lesson, 'plot.asm') };
  if (lesson === '5.4') files['field.asm'] = lessonFile(lesson, 'field.asm');
  return files;
}

function build(source: string, lesson: Lesson = '5.1') {
  const program = assembleProgram({ 'main.asm': source, ...library(lesson) }, 'main.asm', 0x0810);
  expect(program.diagnostics).toEqual([]);
  return program;
}

/** Run a program as the checks do, recording the byte at `watch` at the end of every frame. */
function runWatching(
  source: string,
  options: Partial<RunOptions> & { lesson?: Lesson; watch?: number; input?: InputHold[] } = {},
) {
  const { lesson = '5.1', watch = 0xc000, input = [], ...run } = options;
  const values: number[] = [];
  const r = runner.run(
    build(source, lesson).prg!,
    { ...FRAMES, ...run },
    {
      input,
      sample: (frame, state) => {
        if (Number.isInteger(frame)) values.push(state().memory[watch]!);
        return false;
      },
    },
  );
  return { ...r, values };
}

const hold = (from: number, to: number, what: Partial<InputHold>): InputHold => ({
  from,
  to,
  joy1: 0,
  joy2: 0,
  keys: [],
  ...what,
});

/** Leave the machine in a program that does nothing but loop, with interrupts off. */
function idle() {
  runner.run(build('* = $0810\nsei\nloop jmp loop\n').prg!, { ...FRAMES, frames: 2 });
  return runner.machine;
}

describe('the raster beam (lesson 5.1)', () => {
  it('$D012 is the low 8 bits of the line, bit 7 of $D011 the 9th; 312 lines of 63 cycles', () => {
    const m = idle();
    const lines = new Set<number>();
    let mismatches = 0;
    const seenAs = new Map<number, number>(); // line -> what $D012 read
    for (let i = 0; i < CYCLES_PER_FRAME + 200; i++) {
      m.runCycles(1);
      const { line } = m.raster();
      const [d011, d012] = [m.read(0xd011, 1)[0]!, m.read(0xd012, 1)[0]!];
      if (d012 + ((d011 & 0x80) << 1) !== line) mismatches++;
      lines.add(line);
      seenAs.set(line, d012);
    }
    expect(mismatches).toBe(0);
    expect(lines.size).toBe(312);
    expect(Math.max(...lines)).toBe(311);
    // Lines 256-311 read as 0-55; the beam on line 260 reads 4 (review question "twice").
    expect(seenAs.get(260)).toBe(4);
    expect(seenAs.get(311)).toBe(55);
    // So $D012 reads 4 twice per frame (lines 4 and 260), but 250 only once.
    expect([...seenAs].filter(([, v]) => v === 4).length).toBe(2);
    expect([...seenAs].filter(([, v]) => v === 250).length).toBe(1);
  });

  it('the beam comes back to line 250 every 312 x 63 = 19 656 cycles, about 50 times a second', () => {
    const m = idle();
    const arrivals: number[] = [];
    let last = m.raster().line;
    while (arrivals.length < 3) {
      m.runCycles(1);
      const { line } = m.raster();
      if (line === 250 && last !== 250) arrivals.push(m.cpu().cycles);
      last = line;
    }
    expect(arrivals[1]! - arrivals[0]!).toBe(312 * 63);
    expect(arrivals[2]! - arrivals[1]!).toBe(312 * 63);
    expect(CYCLES_PER_FRAME).toBe(19656);
    // Bauer, section 2.2: the PAL clock is 985 248 Hz.
    expect(CPU_HZ).toBe(985248);
    expect(CPU_HZ / CYCLES_PER_FRAME).toBeCloseTo(50.12, 2);
  });
});

describe('the frame loop (lesson 5.1)', () => {
  const across = () => lessonFile('5.1', 'across.asm');

  it('with wait, the ball moves one column per frame; without it, it is at the edge in frame 1', () => {
    expect(runWatching(across()).values.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5]);
    const fast = across().replace('loop:   jsr wait', 'loop:   ;jsr wait');
    expect(fast).not.toBe(across());
    expect(runWatching(fast, { frames: 3 }).values[0]).toBe(39);
  });

  it('a short loop pass could come back within line 250: the first half of wait prevents that', () => {
    // A loop that only counts frames: without the first half it counts more than one per frame.
    const counter = (withFirstHalf: boolean) => `
        * = $0810
        sei
        lda #0
        sta $c000
loop    jsr wait
        inc $c000
        jmp loop
wait    ${withFirstHalf ? 'lda $d012\n        cmp #250\n        beq wait' : 'nop'}
wait2   lda $d012
        cmp #250
        bne wait2
        rts
`;
    const good = runWatching(counter(true), { frames: 10 }).values;
    const bad = runWatching(counter(false), { frames: 10 }).values;
    expect(good[9]! - good[1]!).toBe(8);
    expect(bad[9]! - bad[1]!).toBeGreaterThan(8);
  });

  it('the KERNAL interrupt comes about 60 times a second and scans the keyboard; sei stops it', () => {
    // $EA31: the KERNAL's IRQ handler; $EA87: SCNKEY, which $FF9F jumps to.
    const rom = runner.machine.read(0xff9f, 3);
    expect([...rom]).toEqual([0x4c, 0x87, 0xea]);
    const count = (source: string) =>
      runner.run(build(source).prg!, { ...FRAMES, frames: 50 }, { count: [0xea31, 0xea87] })
        .executions;
    const on = count('* = $0810\nloop jmp loop\n');
    expect(on.get(0xea31)).toBeGreaterThanOrEqual(59);
    expect(on.get(0xea31)).toBeLessThanOrEqual(61);
    expect(on.get(0xea87)).toBe(on.get(0xea31));
    const off = count('* = $0810\nsei\nloop jmp loop\n');
    expect(off.get(0xea31)).toBe(0);
  });

  it('without sei, the interrupt sometimes hides line 250 and the loop skips a frame', () => {
    // A frame counter: once per frame it adds 1 to a 16-bit count in $C000/$C001.
    const counter = (sei: boolean) => `
        * = $0810
        ${sei ? 'sei' : 'nop'}
        lda #0
        sta $c000
        sta $c001
loop    jsr wait
        inc $c000
        bne loop
        inc $c001
        jmp loop
wait    lda $d012
        cmp #250
        beq wait
wait2   lda $d012
        cmp #250
        bne wait2
        rts
`;
    const count = (sei: boolean) => {
      const r = runner.run(build(counter(sei)).prg!, { ...FRAMES, frames: 500 });
      return r.end.memory[0xc000]! + 256 * r.end.memory[0xc001]!;
    };
    const withSei = count(true);
    const without = count(false);
    expect(withSei).toBeGreaterThanOrEqual(499);
    expect(withSei).toBeLessThanOrEqual(500);
    expect(without).toBeLessThan(withSei);
  });

  it('`col = $c000` is a name for the address, not a byte of the program', () => {
    const program = assemble(
      { 'main.asm': across(), 'plot.asm': lessonFile('5.1', 'plot.asm') },
      'main.asm',
    );
    expect(program.labels.col).toBe(0xc000);
    // lda col assembles as lda $c000 (AD 00 C0)
    const bytes = assemble({ 'a.asm': '* = $0810\ncol = $c000\nlda col\n' }, 'a.asm');
    expect([...bytes.segments[0]!.bytes]).toEqual([0xad, 0x00, 0xc0]);
  });
});

describe('the joystick (lesson 5.2)', () => {
  const PORT = '* = $0810\nsei\nloop lda $dc00\nsta $c000\njmp loop\n';

  it('joystick 2 reads in $DC00: bit 0 up, 1 down, 2 left, 3 right, 4 fire, 0 while held', () => {
    const read = (joy2: number) =>
      runWatching(PORT, { frames: 4, input: [hold(1, 4, { joy2 })] }).values[3]! & 0x1f;
    expect(read(0)).toBe(0x1f);
    expect(read(JOYSTICK_BITS.up)).toBe(0b11110);
    expect(read(JOYSTICK_BITS.down)).toBe(0b11101);
    expect(read(JOYSTICK_BITS.left)).toBe(0b11011);
    expect(read(JOYSTICK_BITS.right)).toBe(0b10111);
    expect(read(JOYSTICK_BITS.fire)).toBe(0b01111);
    expect(read(JOYSTICK_BITS.up | JOYSTICK_BITS.left)).toBe(0b11010); // a diagonal
  });

  it('with nothing held $DC00 reads $7F, as the KERNAL left it before the program started', () => {
    const r = runWatching(PORT, { frames: 3 });
    expect(r.start![0xdc00]).toBe(0x7f);
    expect(r.values[2]).toBe(0x7f);
    // with left held: $7B, as the 5.2 Run's breakpoint condition says
    expect(
      runWatching(PORT, { frames: 3, input: [hold(1, 3, { joy2: JOYSTICK_BITS.left })] }).values[2],
    ).toBe(0x7b);
  });
});

describe('keyboard and joystick share $DC00 (content/README.md, for later modules)', () => {
  it('a line selected in $DC00 reads back as a held direction: %11111101 looks like down', () => {
    const r = runWatching(
      '* = $0810\nsei\nlda #%11111101\nsta $dc00\nloop lda $dc00\nsta $c000\njmp loop\n',
      { frames: 3 },
    );
    expect(r.values[2]! & 0x1f).toBe(0b11101);
  });
});

describe('the keyboard (lesson 5.3)', () => {
  // [key, value for $DC00, bit of $DC01, PETSCII in the KERNAL's decode table]
  const KEYS: [C64Key, number, number, number][] = [
    ['SPACE', 0b01111111, 4, 0x20],
    ['Q', 0b01111111, 6, 0x51],
    ['Z', 0b11111101, 4, 0x5a],
    ['X', 0b11111011, 7, 0x58],
    ['A', 0b11111101, 2, 0x41],
    ['D', 0b11111011, 2, 0x44],
  ];
  const scan = (line: number) =>
    `* = $0810\nsei\nlda #${line}\nsta $dc00\nloop lda $dc01\nsta $c000\njmp loop\n`;

  it.each(KEYS)(
    '%s: select the line in $DC00, its bit in $DC01 is 0 while held',
    (key, line, bit, code) => {
      const held = runWatching(scan(line), { frames: 4, input: [hold(1, 4, { keys: [key] })] });
      expect(held.values[3]).toBe(0xff & ~(1 << bit));
      expect(runWatching(scan(line), { frames: 4 }).values[3]).toBe(0xff);
      // another line does not see it
      const other = line === 0b01111111 ? 0b11111110 : 0b01111111;
      expect(
        runWatching(scan(other), { frames: 4, input: [hold(1, 4, { keys: [key] })] }).values[3],
      ).toBe(0xff);
      // the KERNAL's decode table at $EB81 lists the keys line by line, 8 per line
      const lineNo = Math.log2(~line & 0xff);
      expect(runner.machine.read(0xeb81 + lineNo * 8 + bit, 1)[0]).toBe(code);
    },
  );

  it('with SPACE held, $DC01 reads $EF, as the 5.3 Run breakpoint condition says', () => {
    const held = runWatching(scan(0x7f), { frames: 4, input: [hold(1, 4, { keys: ['SPACE'] })] });
    expect(held.values[3]).toBe(0xef);
  });

  // Calls GETIN every pass; counts the keys it returns in $C010 and keeps the last in $C011.
  const getin = (sei: boolean) => `
        * = $0810
        ${sei ? 'sei' : 'nop'}
        lda #0
        sta $c010
loop    jsr $ffe4
        beq loop
        inc $c010
        sta $c011
        jmp loop
`;

  it('GETIN ($FFE4) hands over a held letter key once, not every frame', () => {
    const r = runWatching(getin(false), {
      frames: 40,
      watch: 0xc010,
      input: [hold(5, 30, { keys: ['Z'] })],
    });
    expect(r.end.memory[0xc010]).toBe(1);
    expect(r.end.memory[0xc011]).toBe(0x5a); // "Z" in PETSCII
  });

  it('after sei, GETIN finds no key: the interrupt that fills its buffer does not run', () => {
    const r = runWatching(getin(true), {
      frames: 40,
      watch: 0xc010,
      input: [hold(5, 30, { keys: ['Z'] })],
    });
    expect(r.end.memory[0xc010]).toBe(0);
  });
});

describe('the paddle (lesson 5.4)', () => {
  it('each frame of the paddle program is done below line 250, long before row 23 (lines 235-242)', () => {
    const source = lessonFile('5.4', 'paddle-solution.asm');
    const program = build(source, '5.4');
    const labels = assemble({ 'main.asm': source, ...library('5.4') }, 'main.asm').labels;
    // run with the joystick held left, the busiest path, then stop at the next `jsr wait`
    runner.run(program.prg!, { ...FRAMES, frames: 10 }, { input: [hold(1, 10, { joy2: 4 })] });
    const m = runner.machine;
    m.setBreakpoints([labels.loop!]);
    const lines: number[] = [];
    for (let i = 0; i < 3; i++) {
      m.runCycles(CYCLES_PER_FRAME); // to the next `loop: jsr wait`: the end of a frame's work
      m.setBreakpoints([]);
      m.step();
      m.setBreakpoints([labels.loop!]);
      lines.push(m.raster().line);
    }
    // 10 plots end well within the bottom border: between line 250 and line 311
    for (const line of lines) {
      expect(line).toBeGreaterThan(250);
      expect(line).toBeLessThan(300);
    }
    m.setBreakpoints([]);
  });
});

describe('the shared routines (module 5)', () => {
  it('every plot.asm of module 5 is the clear, plot and row tables of lesson 4.5', () => {
    const solution = module4('playfield-solution.asm');
    const routines = solution.slice(solution.indexOf('; clear:'));
    for (const lesson of Object.keys(DIRS) as Lesson[]) {
      const file = lessonFile(lesson, 'plot.asm');
      expect(file.slice(file.indexOf('; clear:')), lesson).toBe(routines);
    }
  });

  it('field draws exactly the playfield of the 4.5 Make', () => {
    const screen = (r: { end: { memory: Uint8Array } }) => [
      ...r.end.memory.subarray(0x0400, 0x07e8),
      ...[...r.end.memory.subarray(0xd800, 0xdbe8)].map((c) => c & 0x0f),
    ];
    const viaField = runner.run(
      build('* = $0810\njsr field\nrts\n.include "plot.asm"\n.include "field.asm"\n', '5.4').prg!,
      DEFAULT_RUN,
    );
    const p45 = assembleProgram(
      { 'main.asm': module4('playfield-solution.asm') },
      'main.asm',
      0x0810,
    );
    const original = runner.run(p45.prg!, DEFAULT_RUN);
    expect(viaField.outcome).toBe('returned');
    expect(screen(viaField)).toEqual(screen(original));
  });
});
