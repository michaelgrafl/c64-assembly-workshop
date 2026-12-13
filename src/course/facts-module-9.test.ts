// Facts that the lessons of module 9 state about the C64, checked against the emulator and the
// lesson programs (ADR-0003). Each block names the lessons that rely on it.
// References the lessons cite:
// - "Mapping the Commodore 64" (Sheldon Leemon, 1984): 54272-54296 ($D400-$D418: three voices of
//   seven registers, frequency low and high, pulse width low and high, control (bit 0 gate, bits
//   4-7 triangle, sawtooth, pulse, noise), attack/decay, sustain/release; $D418 bits 0-3 the
//   volume; the registers are write-only).
// - The MOS 6581 data sheet, Table 2 (envelope rates), as quoted in src/emulator/sid.ts
//   (ATTACK_MS, DECAY_MS), and its formula Fout = Fn x Fclk / 16777216, with the PAL clock of
//   985 248 Hz (PAL_CLOCK). The pitch and the times are measured below.
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_RUN, assembleProgram, type InputHold, type ProgramRunner } from '../checks';
import { nodeRunner } from '../checks/runner-node';
import { coreSampleRate } from '../emulator/machine';
import { ATTACK_MS, DECAY_MS } from '../emulator/sid';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const DIRS = {
  '9.1': '9.1-one-voice',
  '9.2': '9.2-the-envelope',
  '9.3': '9.3-sound-effects',
} as const;
type Lesson = keyof typeof DIRS;
const dir = (lesson: Lesson) => new URL(`../../content/module-9/${DIRS[lesson]}/`, import.meta.url);
const lessonFile = (lesson: Lesson, file: string) =>
  readFileSync(new URL(file, dir(lesson)), 'utf8');

/** Assemble `main` of `lesson` with all the lesson's files beside it, or `source` as main.asm. */
function build(lesson: Lesson, main: string, source?: string) {
  const files: Record<string, string> = {};
  for (const f of readdirSync(dir(lesson)))
    if (f.endsWith('.asm')) files[f] = lessonFile(lesson, f);
  if (source !== undefined) files[main] = source;
  const program = assembleProgram(files, main, 0x0810);
  expect(program.diagnostics).toEqual([]);
  return program;
}

interface Seen {
  frequency: number;
  control: number;
  level: number;
  phase: string;
}
/** Run for `frames` frames; voice 1 at the end of every frame (index = frame). */
function watch(program: ReturnType<typeof build>, frames: number, input: InputHold[] = []) {
  const seen: Seen[] = [];
  const record = runner.run(
    program.prg!,
    { ...DEFAULT_RUN, stop: 'frames', frames },
    {
      input,
      sample: (frame, state) => {
        if (!Number.isInteger(frame)) return false;
        const s = state().sid!;
        seen[frame] = {
          frequency: s.regs[0]! | (s.regs[1]! << 8),
          control: s.regs[4]!,
          level: s.envelope[0]!,
          phase: s.phase[0]!,
        };
        return false;
      },
    },
  );
  return { seen, end: record.end };
}
const hold = (from: number, to: number, joy2: number): InputHold => ({
  from,
  to,
  joy1: 0,
  joy2,
  keys: [],
});
const FIRE = 16;
const RIGHT = 8;
/** The frames at whose end `test` holds and did not hold the frame before. */
const starts = (seen: Seen[], test: (s: Seen) => boolean) =>
  seen.flatMap((s, f) => (f > 0 && test(s) && !(seen[f - 1] && test(seen[f - 1]!)) ? [f] : []));

/** One steady note: volume 15, `$F0` in $D406, the control byte `control`, forever. */
const note = (value: number, control: number, extra = '', volume = 15) => `
        * = $0810
        lda #${volume}
        sta $d418
        lda #<${value}
        sta $d400
        lda #>${value}
        sta $d401
        lda #$f0
        sta $d406
${extra}
        lda #${control}
        sta $d404
stay:   jmp stay
`;

/**
 * What comes out of the emulated SID while `source` runs: its loudness (peak to peak) and the
 * frequency of the wave (upward crossings of the mean per second of samples).
 */
function listen(source: string) {
  runner.run(build('9.1', 'main.asm', source).prg!, { ...DEFAULT_RUN, stop: 'frames', frames: 10 });
  const m = runner.machine;
  m.audio();
  const samples: number[] = [];
  for (let i = 0; i < 25; i++) {
    m.runFrames(1);
    samples.push(...m.audio());
  }
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  let up = 0;
  for (let i = 1; i < samples.length; i++) if (samples[i - 1]! < mean && samples[i]! >= mean) up++;
  return {
    hz: up / (samples.length / coreSampleRate(44100)),
    loudness: Math.max(...samples) - Math.min(...samples),
  };
}

describe('one voice (lesson 9.1)', () => {
  it('after switching on, every SID register holds 0', () => {
    const { end } = watch(build('9.1', 'main.asm', '        * = $0810\n        rts\n'), 2);
    expect([...end.sid!.regs]).toEqual(new Array(25).fill(0));
  });

  it('the value is Hz x 17.03: 7493 sounds at 440 Hz, and the table is right', () => {
    expect(2 ** 24 / 985248).toBeCloseTo(17.03, 2);
    const table: [number, number][] = [
      [261.63, 4455],
      [293.66, 5001],
      [329.63, 5613],
      [349.23, 5947],
      [392.0, 6675],
      [440.0, 7493],
      [493.88, 8410],
      [523.25, 8910],
    ];
    for (const [hz, value] of table) expect(Math.round((hz * 2 ** 24) / 985248)).toBe(value);
    // Equal temperament from A = 440 Hz: C is 9 semitones below, the next C 3 above.
    expect(440 * 2 ** (-9 / 12)).toBeCloseTo(261.63, 2);
    expect(440 * 2 ** (3 / 12)).toBeCloseTo(523.25, 2);
    expect(lessonFile('9.1', 'scale.asm')).toContain(table.map(([, v]) => v).join(', '));
    // Measured: the sawtooth and the triangle at 7493 and 4455, and the square wave at 8910.
    expect(listen(note(7493, 0x21)).hz).toBeCloseTo(440, -1);
    expect(listen(note(7493, 0x11)).hz).toBeCloseTo(440, -1);
    expect(listen(note(4455, 0x21)).hz).toBeCloseTo(262, -1);
    const square = listen(note(8910, 0x41, '        lda #8\n        sta $d403'));
    expect(square.hz).toBeCloseTo(523, -1);
    expect(square.loudness).toBeGreaterThan(0.1);
  });

  it('what a note needs: a volume, a waveform, the gate; a pulse also its width', () => {
    expect(listen(note(7493, 0x21)).loudness).toBeGreaterThan(0.1);
    expect(listen(note(7493, 0x81)).loudness).toBeGreaterThan(0.1); // noise
    expect(listen(note(7493, 0x21, '', 0)).loudness).toBe(0); // volume 0
    expect(listen(note(7493, 0x01)).loudness).toBe(0); // the gate, no waveform
    expect(listen(note(7493, 0x20)).loudness).toBe(0); // a waveform, no gate
    expect(listen(note(7493, 0x41)).loudness).toBe(0); // a pulse with the width 0
    // Without $F0 in $D406 (sustain 0, decay 0) the note is gone at once.
    expect(listen(note(7493, 0x21).replace('lda #$f0', 'lda #$00')).loudness).toBe(0);
  });

  it('the registers cannot be read: the CPU and the memory view get 0', () => {
    runner.run(build('9.1', 'main.asm', note(7493, 0x21)).prg!, {
      ...DEFAULT_RUN,
      stop: 'frames',
      frames: 3,
    });
    expect([...runner.machine.read(0xd400, 25)]).toEqual(new Array(25).fill(0));
    expect(runner.machine.sid().regs[4]).toBe(0x21);
  });

  it('the Run program plays for 50 frames; the scale changes its note every 12 frames', () => {
    const tone = watch(build('9.1', 'tone.asm'), 60).seen;
    expect(tone[10]).toMatchObject({ frequency: 7493, control: 0x21, level: 255 });
    const off = starts(tone, (s) => s.control === 0x20)[0]!;
    expect(off).toBeGreaterThanOrEqual(49);
    expect(off).toBeLessThanOrEqual(51);
    const scale = watch(build('9.1', 'scale-solution.asm'), 110).seen;
    const values = [4455, 5001, 5613, 5947, 6675, 7493, 8410, 8910];
    values.forEach((v, i) => expect(scale[12 * i + 6]!.frequency, `note ${i}`).toBe(v));
    expect(scale[109]).toMatchObject({ control: 0x10, level: 0 });
  });
});

describe('the envelope (lesson 9.2)', () => {
  it('the times in the table are the data sheet numbers', () => {
    const rows = [0, 4, 6, 8, 10, 12, 15];
    expect(rows.map((n) => ATTACK_MS[n])).toEqual([2, 38, 68, 100, 500, 1000, 8000]);
    expect(rows.map((n) => DECAY_MS[n])).toEqual([6, 114, 204, 300, 1500, 3000, 24000]);
  });

  it('the Run note: up in about 5 frames, down to 136, held, then a release of over a second', () => {
    const { seen } = watch(build('9.2', 'swell.asm'), 150);
    const top = seen.findIndex((s) => s?.level >= 250);
    expect(top).toBeGreaterThanOrEqual(4); // attack 8: 100 ms, 5 frames
    expect(top).toBeLessThanOrEqual(6);
    expect(seen[2]!.phase).toBe('attack');
    for (let f = 10; f <= 38; f++) expect(seen[f]!.level).toBe(136); // sustain 8: 8 x 17
    expect(seen[30]!.control).toBe(0x21);
    const off = starts(seen, (s) => s.control === 0x20)[0]!;
    expect(off).toBeGreaterThanOrEqual(39);
    expect(off).toBeLessThanOrEqual(41);
    expect(seen[off + 5]!.phase).toBe('release');
    const silent = seen.findIndex((s, f) => f > off && s.level === 0);
    expect(silent - off).toBeGreaterThan(50); // "after a good second"
    expect(silent - off).toBeLessThan(80);
    // Release 4 instead of 10 ends it much faster.
    const fast = watch(
      build('9.2', 'swell.asm', lessonFile('9.2', 'swell.asm').replace('$8a', '$84')),
      150,
    ).seen;
    const fastOff = starts(fast, (s) => s.control === 0x20)[0]!;
    expect(fast.findIndex((s, f) => f > fastOff && s.level === 0) - fastOff).toBeLessThan(10);
  });

  it('sustain S holds the level S x 17; sustain 15 is 255', () => {
    for (const s of [0, 8, 15]) {
      const src = note(7493, 0x21).replace('lda #$f0', `lda #${s * 16}`);
      expect(watch(build('9.1', 'main.asm', src), 12).seen[12]!.level).toBe(s * 17);
    }
  });

  it('the ping (decay 6, sustain 0) is gone after about 0.2 seconds with the gate still on', () => {
    const { seen } = watch(build('9.2', 'swell-ping.asm'), 30);
    expect(seen[2]!.level).toBeGreaterThan(0);
    const gone = seen.findIndex((s, f) => f > 1 && s.level === 0);
    expect(gone).toBeGreaterThanOrEqual(8);
    expect(gone).toBeLessThanOrEqual(12);
    expect(seen[20]).toMatchObject({ control: 0x21, level: 0 });
  });

  it('a gate left on does not start the envelope again; off and on does', () => {
    const broken = watch(build('9.2', 'twice.asm'), 60).seen;
    expect(broken[3]!.level).toBeGreaterThan(0);
    expect(broken[28]).toMatchObject({ frequency: 6675, control: 0x11, level: 0 });
    for (let f = 12; f <= 60; f++) expect(broken[f]!.level).toBe(0);
    const fixed = watch(build('9.2', 'twice-solution.asm'), 60).seen;
    expect(fixed[28]!.frequency).toBe(6675);
    expect(fixed[28]!.level).toBeGreaterThan(0);
    expect(fixed[60]).toMatchObject({ control: 0x10, level: 0 });
  });
});

describe('the driver (lesson 9.3)', () => {
  it('the Run program beeps every 32 frames, about 0.6 s, for 4 frames, with 5 stores a beep', () => {
    const { seen } = watch(build('9.3', 'effects.asm'), 110);
    const on = starts(seen, (s) => s.control === 0x11);
    expect(on).toHaveLength(3);
    expect(on[0]).toBeGreaterThanOrEqual(31);
    expect(on[0]).toBeLessThanOrEqual(33);
    expect(on[1]! - on[0]!).toBeGreaterThanOrEqual(32);
    expect(on[1]! - on[0]!).toBeLessThanOrEqual(33);
    expect((32 * 19656) / 985248).toBeCloseTo(0.64, 2);
    const off = starts(seen, (s) => s.control === 0x00 && s.frequency === 0x2000);
    expect(off.map((f, i) => f - on[i]!)).toEqual([4, 4, 4]);
    expect(seen[on[0]!]).toMatchObject({ frequency: 0x2000, level: 255 });
    const source = lessonFile('9.3', 'effects.asm');
    const body = (from: string, to: string) =>
      source.slice(source.indexOf(`\n${from}`), source.indexOf(`\n${to}`));
    expect(body('sfx:', '; sfxtick').match(/sta \$d4/g)).toHaveLength(4);
    expect(body('sfxtick:', '; The effects').match(/sta \$d4/g)).toHaveLength(1);
  });

  it('the slide: $30 falling by 2 a frame for 16 frames', () => {
    const { seen } = watch(build('9.3', 'effects-slide.asm'), 60);
    const on = starts(seen, (s) => s.control === 0x21)[0]!;
    expect(seen[on]!.frequency).toBe(0x3000);
    expect(seen[on + 4]!.frequency).toBe(0x2800); // the review question
    const off = starts(seen, (s) => s.control === 0x00 && s.frequency !== 0)[0]!;
    expect(off - on).toBeGreaterThanOrEqual(16);
    expect(off - on).toBeLessThanOrEqual(17);
    expect(seen[off]!.frequency).toBe(0x1000);
  });

  it("sfx.asm is the Modify solution's driver", () => {
    const cut = (s: string) =>
      s
        .slice(
          s.indexOf('; sfxinit:'),
          s.includes('; The effects') ? s.indexOf('; The effects') : undefined,
        )
        .replace(/^count: {2}/m, '        ')
        .trim();
    expect(cut(lessonFile('9.3', 'sfx.asm'))).toBe(cut(lessonFile('9.3', 'effects-slide.asm')));
  });

  it("the library reports hits in the carry flag and is otherwise module 8's", () => {
    const old = (file: string) =>
      readFileSync(
        new URL(`../../content/module-8/8.5-game-states/${file}`, import.meta.url),
        'utf8',
      );
    for (const file of ['cell.asm', 'plot.asm', 'field.asm'])
      expect(lessonFile('9.3', file), file).toBe(old(file));
    // The same instructions, but for the reports: clc/sec before rts, and bouncey calling turny.
    const code = (s: string) =>
      s
        .split('\n')
        .map((l) => l.replace(/;.*/, '').replace(/^\w+:/, '').trim())
        .filter((l) => l && !/^(clc|sec|rts)$/.test(l));
    for (const file of ['bricks.asm', 'paddle.asm'])
      expect(code(lessonFile('9.3', file)), file).toEqual(
        code(old(file)).map((l) => l.replace('bne hbno', 'bne hbyes')),
      );
  });

  it('the project: the game of 8.5 with its timeline, and the three effects on it', () => {
    const paddle = watch(build('9.3', 'sound-solution.asm'), 110, [
      hold(3, 5, FIRE),
      hold(10, 24, RIGHT),
    ]);
    const noise = starts(paddle.seen, (s) => s.control === 0x81);
    const bounce = starts(paddle.seen, (s) => s.control === 0x11);
    expect(noise).toEqual([9, 103]); // the bricks of 8.5: frames 9 and 103
    expect(bounce).toEqual([56, 80]); // the paddle at frame 56, then a wall
    expect(paddle.end.memory[0xc023]).toBe(34);
    expect(paddle.end.memory[0xc032]).toBe(3);
    const idle = watch(build('9.3', 'sound-solution.asm'), 300, [
      hold(3, 5, FIRE),
      hold(290, 292, FIRE),
    ]);
    const lost = starts(idle.seen, (s) => s.control === 0x21);
    expect(lost).toEqual([64, 152, 258]); // as in 8.5: the balls are lost at 64, 152 and 258
    expect(idle.seen[64]!.frequency).toBe(0x1800);
    expect(idle.seen[76]!.frequency).toBe(0x0c00);
    expect(idle.seen[84]).toMatchObject({ control: 0, level: 0 });
    expect(idle.seen[285]!.level).toBe(0);
    expect(idle.end.memory[0xc030]).toBe(1); // a new game after the second fire
  });

  it('the starter is the 8.5 solution with the tables and the driver, and is silent', () => {
    const { seen, end } = watch(build('9.3', 'sound.asm'), 110, [
      hold(3, 5, FIRE),
      hold(10, 24, RIGHT),
    ]);
    expect(seen.every((s) => !s || s.level === 0)).toBe(true);
    expect(end.memory[0xc023]).toBe(34);
  });
});
