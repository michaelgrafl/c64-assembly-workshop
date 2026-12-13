// Facts that the Pong project (lesson 6.5, T-084) states about the C64 and about its own game,
// checked against the emulator and the project's files (ADR-0003). The sprite registers and the
// coordinates of the playfield are module 6's (facts-module-6.test.ts); this file measures what
// the brief adds: where the paddles' pixels are, where the ball touches them, and how a match goes.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_RUN, assembleProgram, type ProgramRunner } from '../checks';
import { nodeRunner } from '../checks/runner-node';
import { FIRST_VISIBLE_LINE, SCREEN_WIDTH } from '../emulator/machine';
import { JOY_DOWN, JOY_UP } from '../emulator/machine';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const PONG = new URL('../../content/module-6/6.5-pong/', import.meta.url);
const pong = (file: string) => readFileSync(new URL(file, PONG), 'utf8');
const ball64 = (file: string) =>
  readFileSync(
    new URL(`../../content/module-6/6.4-a-bouncing-ball/${file}`, import.meta.url),
    'utf8',
  );
const LIBRARY = ['ball.asm', 'plot.asm', 'field.asm'];

function build(files: Record<string, string>) {
  const all = { ...files };
  for (const n of LIBRARY) all[n] = pong(n);
  const program = assembleProgram(all, 'main.asm', 0x0810);
  expect(program.diagnostics).toEqual([]);
  return program.prg!;
}

/** The complete game: the last milestone's reference solution. */
const game = () =>
  build(
    Object.fromEntries(
      ['main.asm', 'paddles.asm', 'score.asm', 'pictures.asm'].map((n) => [n, pong(`win/${n}`)]),
    ),
  );

/** Pixels of colour `c` in the picture: a bounding box in picture columns and raster lines. */
function box(picture: Uint8Array, c: number) {
  let [x0, x1, line0, line1] = [Infinity, -1, Infinity, -1];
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
  }
  return { x0, x1, line0, line1 };
}

/**
 * The playfield with the ball red (2) at `ball`, the left paddle green (5) and the right one
 * yellow (7) at the Ys given, drawn from the project's own pictures.
 */
function court(ball: { x: number; y: number }, y1: number, y2: number) {
  const prg = build({
    'main.asm': `
        * = $0810
        sei
        jsr field
        lda #$80
        sta $07f8
        lda #$81
        sta $07f9
        sta $07fa
        lda #2
        sta $d027
        lda #5
        sta $d028
        lda #7
        sta $d029
        lda #${ball.x & 255}
        sta $d000
        lda #${ball.y}
        sta $d001
        lda #40
        sta $d002
        lda #${y1}
        sta $d003
        lda #<320
        sta $d004
        lda #${y2}
        sta $d005
        lda #${4 + (ball.x >> 8)}
        sta $d010
        lda #7
        sta $d015
stay:   jmp stay
        .include "plot.asm"
        .include "field.asm"
        .include "pictures.asm"
`,
    'pictures.asm': pong('pictures.asm'),
  });
  runner.run(prg, { ...DEFAULT_RUN, stop: 'frames', frames: 4 });
  const picture = runner.machine.framebufferIndexed();
  return { ball: box(picture, 2), left: box(picture, 5), right: box(picture, 7) };
}

describe('the files of the project', () => {
  it('plot.asm and field.asm are those of lesson 6.4', () => {
    expect(pong('plot.asm')).toBe(ball64('plot.asm'));
    expect(pong('field.asm')).toBe(ball64('field.asm'));
  });

  it('moveball, bouncey and wait in ball.asm are those of the 6.4 reference solution', () => {
    const solution = ball64('ball-solution.asm');
    const lib = pong('ball.asm');
    const routine = (text: string, from: string, to: string) =>
      text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)) + to.length);
    for (const [from, to] of [
      ['; moveball:', 'sta bally\n        rts\n'],
      ['; bouncey:', 'yok:    rts\n'],
      ['; wait:', 'bne wait2       ; not line 250 yet\n        rts\n'],
    ] as const) {
      expect(routine(lib, from, to).length).toBeGreaterThan(100);
      expect(routine(lib, from, to)).toBe(routine(solution, from, to));
    }
  });

  it('every milestone directory has the same pictures as the starter', () => {
    for (const m of ['court', 'player', 'serve', 'bounce', 'computer', 'score', 'win']) {
      expect(pong(`${m}/pictures.asm`)).toBe(pong('pictures.asm'));
    }
  });
});

describe('where the paddles are', () => {
  it('a paddle is 4 pixels wide and 21 high; the ball touches yours at X 44 and the computer’s at X 312', () => {
    const at44 = court({ x: 44, y: 130 }, 130, 130);
    expect(at44.left.x1 - at44.left.x0 + 1).toBe(4);
    expect(at44.left.line1 - at44.left.line0 + 1).toBe(21);
    expect(at44.ball.x0).toBe(at44.left.x1 + 1); // side by side, no gap, no overlap
    // Sprite X 40 to 43: the paddle's left edge is 4 pixels left of where a ball at X 44 starts.
    expect(at44.ball.x0 - at44.left.x0).toBe(4);
    const at312 = court({ x: 312, y: 130 }, 130, 130);
    expect(at312.right.x1 - at312.right.x0 + 1).toBe(4);
    expect(at312.right.x0).toBe(at312.ball.x1 + 1);
  });

  it('Y 58 is right under the top wall, and at Y 218 the paddle ends 3 lines above the bottom wall', () => {
    // Module 6 measured the ball: at Y 58 it touches the top wall, at Y 234 the bottom wall.
    const top = court({ x: 176, y: 58 }, 58, 218);
    expect(top.left.line0).toBe(top.ball.line0);
    const bottom = court({ x: 176, y: 234 }, 58, 218);
    expect(bottom.ball.line1 - bottom.right.line1).toBe(3);
  });

  it('bally + 7 - pady is 0 to 27 exactly while the ball’s rows and the paddle’s overlap', () => {
    for (let d = -40; d <= 60; d++) {
      const bally = 130 + d;
      const overlap = bally + 7 >= 130 && bally <= 130 + 20; // 8 rows against 21 rows
      const sum = (bally + 7 - 130) & 0xff; // what the 6502 leaves in A
      expect(sum < 28).toBe(overlap);
    }
  });
});

describe('how a match goes', () => {
  /** Play the game; `steer` picks joystick 2 from the variables before each frame. */
  function match(steer: (v: { bally: number; pady1: number }) => number, frames: number) {
    runner.run(game(), { ...DEFAULT_RUN, stop: 'frames', frames: 1 });
    const m = runner.machine;
    const points: { frame: number; score: string }[] = [];
    let last = '0:0';
    for (let frame = 2; frame <= frames; frame++) {
      const v = m.readRam(0xc000, 0x24);
      m.setJoystick(2, steer({ bally: v[0x12]!, pady1: v[0]! }));
      m.runCycles(19656);
      const s = m.readRam(0xc020, 4);
      const score = `${s[0]}:${s[1]}`;
      if (score !== last) points.push({ frame, score });
      last = score;
      if (s[3]) break;
    }
    m.setJoystick(2, 0);
    return { points, over: m.readRam(0xc023, 1)[0] === 1 };
  }

  it('left alone, you lose 0 : 3 within 240 frames (the last milestone’s test)', () => {
    const r = match(() => 0, 300);
    expect(r.over).toBe(true);
    expect(r.points.map((p) => p.score)).toEqual(['0:1', '0:2', '0:3']);
    expect(r.points[2]!.frame).toBeLessThan(240);
  });

  it('the computer returns every gentle ball: 4000 frames of middle hits, no point', () => {
    const r = match(({ bally, pady1 }) => {
      const target = bally - 6; // the ball's middle level with the paddle's
      return pady1 > target + 3 ? JOY_UP : pady1 < target - 3 ? JOY_DOWN : 0;
    }, 4000);
    expect(r.points).toEqual([]);
  }, 60_000);

  it('the computer cannot follow every steep ball: hitting with the bottom end wins 3 : 0', () => {
    const r = match(({ bally, pady1 }) => {
      const target = bally - 16; // the ball on the paddle's bottom quarter
      return pady1 > target + 3 ? JOY_UP : pady1 < target - 3 ? JOY_DOWN : 0;
    }, 2000);
    expect(r.points.map((p) => p.score)).toEqual(['1:0', '2:0', '3:0']);
    expect(r.over).toBe(true);
  }, 60_000);
});
