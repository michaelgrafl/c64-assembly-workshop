// What the capstone's brief (lesson 10.1) says, checked against the emulator and the reference
// solution (ADR-0003). The milestone tests themselves are checked by content.test.ts.
import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_RUN, assembleProgram, type InputHold, type ProgramRunner } from '../checks';
import { nodeRunner } from '../checks/runner-node';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const root = new URL('../../content/module-10/10.1-breakout/', import.meta.url);
const MILESTONES = ['frame', 'paddle', 'ball', 'bricks', 'score', 'sound', 'levels'];
function files(milestone = 'levels'): Record<string, string> {
  const dir = new URL(`${milestone}/`, root);
  return Object.fromEntries(
    readdirSync(dir).map((f) => [f, readFileSync(new URL(f, dir), 'utf8')]),
  );
}
function build(source = files()) {
  const p = assembleProgram(source, 'main.asm', 0x0810);
  expect(p.diagnostics).toEqual([]);
  return p;
}
const FIRE = 16;
const LEFT = 4;
const entry = (
  from: number,
  to: number,
  joy2: number,
  set?: Record<number, number>,
): InputHold => ({
  from,
  to,
  joy1: 0,
  joy2,
  keys: [],
  ...(set ? { set: Object.entries(set).map(([a, value]) => ({ address: Number(a), value })) } : {}),
});
/** The ball flying: state 1, X, Y, dx (signed), dy (signed), as the milestone tests set it. */
const ball = (x: number, y: number, dx: number, dy: number) => ({
  0xc030: 1,
  0xc010: x & 255,
  0xc011: x >> 8,
  0xc012: y,
  0xc013: dx & 255,
  0xc014: dx < 0 ? 255 : 0,
  0xc015: dy & 255,
});
interface Look {
  x: number;
  y: number;
  tick: number;
  state: number;
  left: number;
  level: number;
  dx: number;
  digit: number;
}
function watch(source: Record<string, string>, frames: number, input: InputHold[]): Look[] {
  const seen: Look[] = [];
  runner.run(
    build(source).prg!,
    { ...DEFAULT_RUN, stop: 'frames', frames },
    {
      input,
      sample: (frame, state) => {
        if (Number.isInteger(frame)) {
          const m = state().memory;
          seen[frame] = {
            x: m[0xc010]! + 256 * m[0xc011]!,
            y: m[0xc012]!,
            tick: m[0xc02f]!,
            state: m[0xc030]!,
            left: m[0xc023]!,
            level: m[0xc036]!,
            dx: m[0xc013]!,
            digit: m[0x07e4]!,
          };
        }
        return false;
      },
    },
  );
  return seen;
}

describe('the brief (lesson 10.1)', () => {
  it('the five cells of the paddle give dx -3, -2, unchanged, +2, +3', () => {
    const dx = [0, 1, 2, 3, 4].map(
      (cell) => watch(files(), 24, [entry(10, 10, 0, ball(160 + 8 * cell, 210, 0, 2))])[20]!.dx,
    );
    expect(dx).toEqual([0xfd, 0xfe, 0, 2, 3]);
  });

  it('the ball touches a brick and the paddle without sinking in: it turns at Y 130, 82 and 218', () => {
    const turn = (y: number, dy: number) => {
      const ys = watch(files(), 24, [entry(10, 10, 0, ball(176, y, 0, dy))])
        .slice(10)
        .map((s) => s.y);
      return dy < 0 ? Math.min(...ys) : Math.max(...ys);
    };
    expect(turn(134, -2)).toBe(130); // row 9 ends at Y 50 + 80 - 1 = 129
    expect(turn(70, 2)).toBe(82); // row 5 starts at Y 50 + 40 = 90, the ball is 8 high
    expect(turn(210, 2)).toBe(218); // row 22 starts at Y 226
  });

  it('a wall that turns the ball in every frame keeps it; one that looks at dx does not', () => {
    const input = [entry(5, 80, LEFT), entry(23, 23, 0, ball(32, 208, 0, 2))];
    const good = watch(files(), 60, input);
    expect(good[45]!.x).toBeGreaterThan(50);
    const broken = files();
    const from = broken['ball.asm']!.indexOf('\nbouncex:') + 1;
    const to = broken['ball.asm']!.indexOf('\nturnx:') + 1;
    broken['ball.asm'] =
      broken['ball.asm']!.slice(0, from) +
      `bouncex:
        lda ballxh
        bne right
        lda ballx
        cmp #33
        bcc turnx
        clc
        rts
right:  lda ballx
        cmp #72
        bcs turnx
        clc
        rts
` +
      broken['ball.asm']!.slice(to);
    const bad = watch(broken, 60, input);
    for (let f = 35; f <= 60; f++) expect(bad[f]!.x).toBeLessThanOrEqual(32);
  });

  it('level 10 shows 0: level counts in decimal', () => {
    const seen = watch(files(), 30, [
      entry(10, 10, 0, { ...ball(176, 134, 0, -2), 0xc023: 1, 0xc036: 9 }),
    ]);
    expect(seen[25]).toMatchObject({ level: 0x10, digit: 0x30, left: 32, state: 0 });
  });

  it('a frame of the game fits in a frame, a new wall too; only a new game may skip one', () => {
    const jumps = (seen: Look[], from: number) =>
      seen.flatMap((s, f) => (f > from ? [(s.tick - seen[f - 1]!.tick) & 255] : []));
    const play = watch(files(), 200, [entry(8, 9, FIRE)]);
    expect(new Set(jumps(play, 8))).toEqual(new Set([1]));
    const next = watch(files(), 60, [entry(10, 10, 0, { ...ball(176, 134, 0, -2), 0xc023: 1 })]);
    expect(next[40]!.level).toBe(2);
    expect(new Set(jumps(next, 8))).toEqual(new Set([1]));
    const again = watch(files(), 60, [
      entry(10, 10, 0, { ...ball(100, 220, 0, 2), 0xc032: 1 }),
      entry(34, 35, FIRE),
    ]);
    expect(again[60]!.state).toBe(0);
    expect(jumps(again, 8).filter((j) => j !== 1).length).toBeLessThanOrEqual(1);
  });

  it('the exported program starts after a cold start, loaded and started with RUN', () => {
    const prg = build().prg!;
    expect([prg[0], prg[1]]).toEqual([0x01, 0x08]); // loads at $0801, BASIC's start
    const m = runner.machine;
    m.setBreakpoints([]);
    m.releaseKeys();
    m.setJoystick(2, 0);
    m.reset();
    m.runFrames(200); // READY.
    m.loadPrg(prg);
    // LOAD also sets the end of the BASIC program ($2D/$2E), which RUN's CLR uses.
    const end = 0x0801 + prg.length - 2;
    m.write(0x2d, Uint8Array.of(end & 255, end >> 8));
    m.typeText('RUN\r');
    m.runFrames(60);
    const text = [...m.read(0x05c8, 8)];
    expect(text).toEqual([...'BREAKOUT'].map((c) => c.charCodeAt(0) - 64));
    const tick = m.read(0xc02f, 1)[0]!;
    m.runFrames(10);
    expect((m.read(0xc02f, 1)[0]! - tick) & 255).toBe(10);
  });

  it('every milestone keeps clear of $2000 and the character set at $3000', () => {
    for (const id of MILESTONES) {
      const p = build(files(id));
      const code = p.listing.filter((l) => l.address !== null && l.address < 0x2000);
      const last = code.at(-1)!;
      expect(last.address! + last.bytes.length, id).toBeLessThanOrEqual(0x2000);
      expect(0x0801 + p.prg!.length - 2, id).toBeLessThanOrEqual(0x3000);
    }
  });
});
