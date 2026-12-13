// T-083: the sprite checks (`sprite`, `sprite-moves`), parsed and judged on the real emulator.
// Format: docs/lesson-format.md, "Sprite checks". The registers themselves are checked against the
// picture in src/course/facts-module-6.test.ts.
import { beforeAll, describe, expect, it } from 'vitest';
import { describeCheck, runChecks, type CheckReport } from './evaluate';
import type { ProgramRunner } from './runner';
import { nodeRunner } from './runner-node';
import { DEFAULT_RUN, parseChecks, type RunOptions } from './spec';
import { Issues } from './schema';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const RETURN: RunOptions = { ...DEFAULT_RUN };
const FRAMES: RunOptions = { ...DEFAULT_RUN, stop: 'frames', frames: 30 };

function parse(checks: unknown[], run: RunOptions) {
  const issues = new Issues();
  const specs = parseChecks(checks, run, 'checks', issues);
  return { specs, issues: issues.list };
}

function check(source: string, checks: unknown[], run: RunOptions = RETURN): CheckReport {
  const { specs, issues } = parse(checks, run);
  expect(issues).toEqual([]);
  return runChecks(runner, { 'main.asm': source }, 'main.asm', specs, run);
}

const result = (report: CheckReport, id: string) => report.results.find((r) => r.id === id)!;

/** Sprite 0 on at X 300 (9th bit set), Y 120, yellow, data at $2000 (pointer $80). */
const SHOW = `
        * = $0810
        lda #$80
        sta $07f8       ; sprite 0's pointer: $80 x 64 = $2000
        lda #1
        sta $d015       ; sprite 0 on
        lda #<300
        sta $d000
        lda #1
        sta $d010       ; 9th bit of sprite 0's X
        lda #120
        sta $d001
        lda #7
        sta $d027
        rts
`;

describe('sprite', () => {
  it('passes when the sprite is as required, X with its 9th bit', () => {
    const r = check(SHOW, [
      { id: 'all', title: 'all', kind: 'sprite', sprite: 0, on: true, x: 300, y: 120, colour: 7 },
      { id: 'data', title: 'data', kind: 'sprite', sprite: 0, data: '$2000', pointer: '$80' },
      { id: 'range', title: 'range', kind: 'sprite', sprite: 0, x: '256-320', y: '$50-$80' },
      { id: 'off', title: 'off', kind: 'sprite', sprite: 1, on: false },
    ]);
    expect(r.results.map((x) => x.status)).toEqual(['pass', 'pass', 'pass', 'pass', 'pass']);
    expect(result(r, 'all').expected).toBe('sprite 0: on, X 300, Y 120, colour $07 (yellow)');
    expect(result(r, 'range').expected).toBe('sprite 0: X 256 to 320, Y 80 to 128');
  });

  it('says what is wrong, in plain words', () => {
    const r = check(SHOW, [
      { id: 'x', title: 'x', kind: 'sprite', sprite: 0, x: 280 },
      { id: 'xy', title: 'xy', kind: 'sprite', sprite: 0, x: '32-280', y: 120 },
      { id: 'on', title: 'on', kind: 'sprite', sprite: 1, on: true },
      { id: 'colour', title: 'colour', kind: 'sprite', sprite: 0, colour: 1 },
      { id: 'data', title: 'data', kind: 'sprite', sprite: 0, data: '$2040' },
      { id: 'two', title: 'two', kind: 'sprite', sprite: 0, on: false, y: 50 },
    ]);
    const detail = (id: string) => result(r, id).detail;
    expect(detail('x')).toBe('sprite 0 is at X 300, expected X 280');
    expect(detail('xy')).toBe('sprite 0 is at X 300, Y 120, expected X 32 to 280');
    expect(detail('on')).toBe('sprite 1 is off, expected on (bit 1 of $D015)');
    expect(detail('colour')).toBe(
      "sprite 0's colour ($D027) is $07 (yellow), expected $01 (white)",
    );
    expect(detail('data')).toBe(
      "sprite 0's data is at $2000 (pointer $80), expected $2040 (pointer $81)",
    );
    expect(detail('two')).toBe(
      'sprite 0 is on, expected off (bit 0 of $D015); sprite 0 is at Y 120, expected Y 50',
    );
  });

  it('works inside within and with a frame', () => {
    const r = check(SHOW, [
      {
        id: 'w',
        title: 'w',
        kind: 'within',
        frames: 1,
        check: { kind: 'sprite', sprite: 0, x: 300 },
      },
    ]);
    expect(result(r, 'w').status).toBe('pass');
  });

  it('rejects checks that ask for nothing or impossible values', () => {
    const bad = (c: Record<string, unknown>) =>
      parse([{ id: 'c', title: 'c', kind: 'sprite', ...c }], RETURN).issues.join('\n');
    expect(bad({ sprite: 0 })).toContain('needs at least one of on, x, y, colour, pointer, data');
    expect(bad({ sprite: 8, on: true })).toContain('out of range');
    expect(bad({ sprite: 0, x: 512 })).toContain('out of range');
    expect(bad({ sprite: 0, x: '300-200' })).toContain('a range going upwards');
    expect(bad({ sprite: 0, y: 256 })).toContain('out of range');
    expect(bad({ sprite: 0, data: '$2010' })).toContain('multiple of 64');
    expect(bad({ sprite: 0, colour: 16 })).toContain('out of range');
    expect(bad({ sprite: 0, on: 'yes' })).toContain('true or false');
    expect(bad({ sprite: 0, xx: 3 })).toContain('unknown key');
  });
});

/** Moves sprite 0 one pixel right per frame from X 250 with a 16-bit X; Y goes up by 2. */
const MOVE = (ninth: boolean) => `
        * = $0810
        sei
        lda #250
        sta $c000
        lda #0
        sta $c001
        lda #100
        sta $d001
loop    lda $d012
        cmp #250
        bne loop
        lda $c000
        sta $d000
        ${ninth ? 'lda $c001\n        sta $d010' : ''}
        inc $c000
        bne same
        inc $c001
same    dec $d001
        dec $d001
wait2   lda $d012
        cmp #250
        beq wait2
        jmp loop
`;

describe('sprite-moves', () => {
  const MOVES = { id: 'm', title: 'm', kind: 'sprite-moves', sprite: 0, dx: 1, dy: -2 };

  it('follows X across 255 to 256 when the program sets the 9th bit', () => {
    const r = check(MOVE(true), [{ ...MOVES, every: '3-20' }], FRAMES);
    expect(result(r, 'm').status).toBe('pass');
    expect(result(r, 'm').expected).toBe(
      'sprite 0 moves by X +1, Y -2 from the frame before, at the end of every frame 3–20',
    );
  });

  it('fails where the X position wraps without it', () => {
    const r = check(MOVE(false), [{ ...MOVES, every: '3-20' }], FRAMES);
    expect(result(r, 'm').detail).toMatch(
      /^at the end of frame \d+: sprite 0 went from X 255, Y \d+ to X 0, Y \d+, expected X 256, Y \d+$/,
    );
  });

  it('needs a frame, like change', () => {
    expect(parse([MOVES], FRAMES).issues.join()).toContain('needs after, every or by');
    expect(parse([{ ...MOVES, dx: 600, every: 3 }], FRAMES).issues.join()).toContain(
      'out of range',
    );
  });

  it('describes itself', () => {
    const { specs } = parse([{ ...MOVES, dx: 0, dy: 2, after: 5 }], FRAMES);
    expect(describeCheck(specs[1]!)).toBe(
      'sprite 0 moves by X 0, Y +2 from the frame before, at the end of frame 5',
    );
  });
});
