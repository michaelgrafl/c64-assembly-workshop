// Facts that the lessons of module 8 state about the C64, checked against the emulator, its ROMs
// and the lesson programs (ADR-0003). Each block names the lessons that rely on it.
// References the lessons cite:
// - "Mapping the Commodore 64" (Sheldon Leemon, 1984): 1 ($01 bit 2, CHAREN: 0 switches the
//   character ROM in at $D000-$DFFF instead of the I/O devices); 53272 ($D018: bits 1-3 the
//   character set's address in steps of 2048, bits 4-7 the screen's in steps of 1024); 53278 and
//   53279 ($D01E sprite to sprite, $D01F sprite to foreground collisions, one bit per sprite,
//   cleared when read). Every one of these is measured below.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_RUN,
  assembleProgram,
  pictureLine,
  type InputHold,
  type ProgramRunner,
} from '../checks';
import { nodeRunner } from '../checks/runner-node';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const DIRS = {
  '8.1': '8.1-which-cell',
  '8.2': '8.2-hitting-a-brick',
  '8.3': '8.3-a-wall-of-bricks',
  '8.4': '8.4-your-own-characters',
  '8.5': '8.5-game-states',
} as const;
type Lesson = keyof typeof DIRS;
const LESSONS = Object.keys(DIRS) as Lesson[];
const LIBRARY = ['plot.asm', 'field.asm', 'ball.asm', 'cell.asm', 'wall.asm', 'bricks.asm'];
const lessonFile = (lesson: Lesson, file: string) =>
  readFileSync(new URL(`../../content/module-8/${DIRS[lesson]}/${file}`, import.meta.url), 'utf8');
const has = (lesson: Lesson, file: string) => {
  try {
    lessonFile(lesson, file);
    return true;
  } catch {
    return false;
  }
};
const module6 = (file: string) =>
  readFileSync(
    new URL(`../../content/module-6/6.4-a-bouncing-ball/${file}`, import.meta.url),
    'utf8',
  );

/** Assemble `source` as the entry file, with the library files of `lesson` beside it. */
function build(source: string, lesson: Lesson | null = null) {
  const files: Record<string, string> = { 'main.asm': source };
  if (lesson) {
    for (const name of [...LIBRARY, 'paddle.asm'])
      if (has(lesson, name)) files[name] = lessonFile(lesson, name);
  }
  const program = assembleProgram(files, 'main.asm', 0x0810);
  expect(program.diagnostics).toEqual([]);
  return program;
}

function run(
  source: string,
  frames: number,
  lesson: Lesson | null = null,
  input: InputHold[] = [],
  watch: number[] = [],
) {
  const seen: number[][] = [];
  const record = runner.run(
    build(source, lesson).prg!,
    { ...DEFAULT_RUN, stop: 'frames', frames },
    {
      picture: true,
      input,
      sample: (frame, state) => {
        if (Number.isInteger(frame)) seen[frame] = watch.map((a) => state().memory[a]!);
        return false;
      },
    },
  );
  return { memory: record.end.memory, picture: record.end.picture!, seen };
}

const bytes = (memory: Uint8Array, from: number, n: number) => [...memory.subarray(from, from + n)];
const hold = (from: number, to: number, joy2: number): InputHold => ({
  from,
  to,
  joy1: 0,
  joy2,
  keys: [],
});
const FIRE = 16;
const RIGHT = 8;

/** The 8.1 Run program with the ball somewhere else. */
const markAt = (file: string, x: number, y: number) =>
  lessonFile('8.1', file)
    .replace(/lda #<\d+/, `lda #<${x}`)
    .replace(/lda #>\d+/, `lda #>${x}`)
    .replace(/lda #\d+\n(\s+sta bally)/, `lda #${y}\n$1`);

describe('from sprite coordinates to a cell (lesson 8.1)', () => {
  it('cell gives (X + 4 - 24) / 8 and (Y + 4 - 50) / 8, also past X 255', () => {
    for (const [x, y] of [
      [24, 50],
      [27, 53],
      [28, 54],
      [60, 200],
      [252, 100],
      [255, 100],
      [256, 100],
      [275, 100],
      [276, 100],
      [300, 100],
      [336, 234],
    ] as const) {
      const m = run(markAt('mark.asm', x, y), 3, '8.1').memory;
      expect(bytes(m, 0xc016, 2), `X ${x}, Y ${y}`).toEqual([
        Math.floor((x - 20) / 8),
        Math.floor((y - 46) / 8),
      ]);
    }
  });

  it('the Make starter is right up to column 31 and wrong from X 276 on', () => {
    const buggy = (x: number) => {
      const src = lessonFile('8.1', 'trail.asm')
        .replace('lda #240', `lda #<${x}`)
        .replace(/lda #0\n(\s+sta ballxh)/, `lda #>${x}\n$1`)
        .replace('lda #2\n        sta dx', 'lda #0\n        sta dx')
        .replace('lda #1\n        sta dy', 'lda #0\n        sta dy');
      return run(src, 4, '8.1').memory[0xc016];
    };
    expect(buggy(240)).toBe(27);
    expect(buggy(270)).toBe(31);
    expect(buggy(275)).toBe(31);
    expect(buggy(276)).toBe(0);
    expect(buggy(300)).toBe(3);
  });

  it('the lesson text shows the cell routine the programs use', () => {
    const lib = lessonFile('8.2', 'cell.asm');
    const routine = lib.slice(lib.indexOf('cell:   sec'), lib.indexOf('; look:'));
    for (const file of ['mark.asm', 'mark-yellow.asm', 'trail-solution.asm'])
      expect(lessonFile('8.1', file), file).toContain(routine.trimEnd());
  });
});

describe('the library files (all lessons)', () => {
  it('plot.asm and field.asm are those of module 6, and the copies are equal', () => {
    for (const lesson of LESSONS) {
      expect(lessonFile(lesson, 'plot.asm'), lesson).toBe(module6('plot.asm'));
      expect(lessonFile(lesson, 'field.asm'), lesson).toBe(module6('field.asm'));
      for (const name of ['ball.asm', 'cell.asm'] as const) {
        if (has(lesson, name))
          expect(lessonFile(lesson, name), `${lesson} ${name}`).toBe(
            lessonFile(name === 'ball.asm' ? '8.1' : '8.2', name),
          );
      }
    }
  });

  it('ball.asm holds the routines and the picture of the 6.4 project', () => {
    const solution = module6('ball-solution.asm');
    const lib = lessonFile('8.1', 'ball.asm');
    const from = (text: string, a: string, b: string) =>
      text.slice(text.indexOf(a), text.indexOf(b, text.indexOf(a)));
    expect(from(lib, '; showball:', '        * = $2000')).toContain(
      from(solution, '; showball:', '        .include "plot.asm"').trimEnd(),
    );
    expect(lib.slice(lib.indexOf('        * = $2000'))).toBe(
      solution.slice(solution.indexOf('        * = $2000')),
    );
  });

  it('wall in 8.4 and 8.5 is the routine of 8.3', () => {
    const w = lessonFile('8.3', 'wall.asm');
    const routine = w.slice(w.indexOf('; wall: draw'), w.indexOf('; brick: draw')).trimEnd();
    expect(lessonFile('8.4', 'wall.asm')).toContain(routine);
    expect(lessonFile('8.5', 'bricks.asm')).toContain(routine);
    for (const file of ['wall-six.asm', 'smash.asm', 'smash-solution.asm'])
      expect(lessonFile('8.3', file).includes('wall:   lda #0'), file).toBe(true);
  });
});

describe('reading the screen and the collision register (lesson 8.2)', () => {
  const ball = () => {
    const lib = lessonFile('8.2', 'ball.asm');
    return lib.slice(lib.indexOf('        * = $2000'));
  };
  /** The ball on row 0, column 0, over the character `cell`; then `body`. */
  const over = (cell: string, body: string) => `
        * = $0810
        sei
        lda #${cell}
        sta $0400
        lda #$80
        sta $07f8
        lda #24
        sta $d000
        lda #50
        sta $d001
        lda #1
        sta $d015
        lda $d01f       ; forget what was
${body}
stay:   jmp stay
wait:   lda $d012
        cmp #250
        beq wait
wait2:  lda $d012
        cmp #250
        bne wait2
        rts
${ball()}`;
  const READ = `        jsr wait
        jsr wait
        lda $d01f
        sta $c000
        lda $d01f
        sta $c001
        jsr wait
        lda $d01f
        sta $c002`;

  it('$D01F bit 0 is set when sprite 0 is drawn over character pixels; reading clears it', () => {
    // read, read again at once, read a frame later
    expect(bytes(run(over('$a0', READ), 10).memory, 0xc000, 3)).toEqual([1, 0, 1]);
    expect(bytes(run(over('$66', READ), 10).memory, 0xc000, 3)).toEqual([1, 0, 1]);
    expect(bytes(run(over('$20', READ), 10).memory, 0xc000, 3)).toEqual([0, 0, 0]);
  });

  it('a bit nobody read stays set after the sprite moved away', () => {
    const body = `        jsr wait
        jsr wait
        lda #100
        sta $d000       ; away from the block
        jsr wait
        jsr wait
        jsr wait
        lda $d01f
        sta $c000
        lda $d01f
        sta $c001`;
    expect(bytes(run(over('$a0', body), 12).memory, 0xc000, 2)).toEqual([1, 0]);
  });

  it('screen code $A0 is a solid block and $66 a chequered one', () => {
    const m = run(
      `* = $0810
        sei
        lda $01
        and #%11111011
        sta $01
        ldx #0
l:      lda $d000+$66*8,x
        sta $c000,x
        lda $d000+$a0*8,x
        sta $c008,x
        inx
        cpx #8
        bne l
        lda $01
        ora #%00000100
        sta $01
        rts`,
      3,
    ).memory;
    expect(bytes(m, 0xc000, 8)).toEqual([0xcc, 0xcc, 0x33, 0x33, 0xcc, 0xcc, 0x33, 0x33]);
    expect(bytes(m, 0xc008, 8)).toEqual(new Array(8).fill(0xff));
  });

  it('the Run program hits bricks in frames 12, 66 and 120, in columns 22, 35 and 28', () => {
    const { seen, memory } = run(lessonFile('8.2', 'hit.asm'), 130, '8.2', [], [0xc015, 0xc016]);
    const turnsDown = seen
      .map((v, f) => ({ f, v }))
      .filter(({ f, v }) => f > 2 && v[0] === 2 && seen[f - 1]![0] === 0xfe);
    expect(turnsDown.map((t) => [t.f, t.v[1]])).toEqual([
      [12, 22],
      [66, 35],
      [120, 28],
    ]);
    expect(memory[0xc018]).toBe(1);
  });
});

describe('the wall (lesson 8.3)', () => {
  it('the Make solution takes the bricks at columns 20 and 24 of row 9, in frames 15 and 125', () => {
    const { seen } = run(lessonFile('8.3', 'smash-solution.asm'), 140, '8.3', [], [0xc023]);
    expect(seen[14]).toEqual([36]);
    expect(seen[15]).toEqual([35]);
    expect(seen[124]).toEqual([35]);
    expect(seen[125]).toEqual([34]);
  });
});

describe('the character set (lesson 8.4)', () => {
  it('after switching on, $D018 is $15 (characters at $1000) and $01 is $37 (bit 2 set)', () => {
    const m = run('* = $0810\nrts\n', 2).memory;
    expect(m[0xd018]).toBe(0x15);
    expect(((m[0xd018]! >> 1) & 7) * 0x800).toBe(0x1000);
    expect((m[0xd018]! >> 4) * 0x400).toBe(0x0400);
    expect(m[0x01]).toBe(0x37);
  });

  it('the KERNAL interrupt handler ends by reading $DC0D', () => {
    const m = run('* = $0810\nrts\n', 2).memory;
    expect(bytes(m, 0xea7e, 3)).toEqual([0xad, 0x0d, 0xdc]); // lda $dc0d
  });

  it('with bit 2 of $01 clear the CPU reads the character ROM at $D000: the letter A at $D008', () => {
    const m = run(lessonFile('8.4', 'chars.asm'), 8, '8.4').memory;
    expect(bytes(m, 0x3008, 8)).toEqual([0x18, 0x3c, 0x66, 0x7e, 0x66, 0x66, 0x66, 0x00]);
    expect(m[0x01]! & 4).toBe(4);
    expect(0x3000 + 0x40 * 8).toBe(0x3200);
    expect(m[0xd018]! & 0xfe).toBe(0x1c);
  });

  it('the VIC-II draws the cells from RAM at $3000: the bricks get their empty last line', () => {
    // row 5 is raster lines 91 to 98; the background is blue (6), the bricks of row 5 red (2)
    const solid = run(lessonFile('8.3', 'wall.asm'), 6, '8.3').picture;
    const own = run(lessonFile('8.4', 'chars.asm'), 8, '8.4').picture;
    expect(pictureLine(solid, 97).screen).toBe(2);
    expect(pictureLine(solid, 98).screen).toBe(2);
    expect(pictureLine(own, 97).screen).toBe(2);
    expect(pictureLine(own, 98).screen).toBe(6);
  });
});

describe('states (lesson 8.5)', () => {
  it('.word writes the low byte first, and jmp (jump) goes to the address stored there', () => {
    const m = run(
      `* = $0810
jump    = $c040
        lda table
        sta $c000       ; the table's bytes
        lda table+1
        sta $c001
        lda table
        sta jump
        lda table+1
        sta jump+1
        jmp (jump)
        lda #1          ; skipped
        sta $c002
there:  lda #2
        sta $c003
        rts
table:  .word $1234
`,
      2,
    ).memory;
    expect(bytes(m, 0xc000, 2)).toEqual([0x34, 0x12]);
    const m2 = run(
      `* = $0810
jump    = $c040
        lda #0
        sta $c002
        lda table
        sta jump
        lda table+1
        sta jump+1
        jmp (jump)
        lda #1          ; skipped
        sta $c002
there:  lda #2
        sta $c003
        rts
table:  .word there
`,
      2,
    ).memory;
    expect(bytes(m2, 0xc002, 2)).toEqual([0, 2]);
  });

  it('the paddle returns the ball at Y 218; a ball left alone is lost at frame 64', () => {
    const watch = [0xc030, 0xc012, 0xc015, 0xc032];
    const game = lessonFile('8.5', 'game-solution.asm');
    const played = run(game, 110, '8.5', [hold(3, 5, FIRE), hold(10, 24, RIGHT)], watch).seen;
    expect(played[55]!.slice(1, 3)).toEqual([216, 2]);
    expect(played[56]!.slice(1, 3)).toEqual([218, 0xfe]);
    expect(played.slice(6).every((v) => v[0] === 1 && v[3] === 3)).toBe(true);
    const idle = run(game, 300, '8.5', [hold(3, 5, FIRE), hold(290, 292, FIRE)], watch).seen;
    const states = idle.map((v) => v[0]);
    expect(states.indexOf(1)).toBe(4);
    expect(states.indexOf(2)).toBe(64);
    expect(states.indexOf(3)).toBe(278);
    expect(idle[289]![3]).toBe(0);
    expect(idle[300]!.filter((_, i) => i !== 1 && i !== 2)).toEqual([1, 3]);
  });
});
