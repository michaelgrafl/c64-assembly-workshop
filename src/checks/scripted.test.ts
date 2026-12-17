// T-070: checks at a frame, the change condition, and scripted runs with joystick and key input,
// on the real emulator. Format: docs/lesson-format.md, "Scripted runs"; ADR-0018.
import { beforeAll, describe, expect, it } from 'vitest';
import { runChecks, type CheckReport } from './evaluate';
import type { ProgramRunner } from './runner';
import { nodeRunner } from './runner-node';
import { DEFAULT_RUN, parseChecks, parseRuns, type RunOptions } from './spec';
import { Issues } from './schema';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const FRAMES: RunOptions = { ...DEFAULT_RUN, stop: 'frames', frames: 30 };

function parse(checks: unknown[], runs?: unknown[], options: Partial<RunOptions> = {}) {
  const run = { ...FRAMES, ...options };
  const issues = new Issues();
  // an exercise with runs may leave out its own checks (src/course/parse.ts); keep assembles
  const specs = parseChecks(
    checks.length ? checks : [{ id: 'assembles', title: 'Program assembles', kind: 'assembles' }],
    run,
    'checks',
    issues,
  );
  const scripted =
    runs === undefined ? [] : parseRuns(runs, run, 'runs', issues, new Set(specs.map((c) => c.id)));
  return { run, specs, scripted, issues: issues.list };
}

/** Run `source` (as main.asm) against checks and runs written as in a lesson file. */
function check(
  source: string,
  checks: unknown[],
  runs?: unknown[],
  options: Partial<RunOptions> = {},
): CheckReport {
  const { run, specs, scripted, issues } = parse(checks, runs, options);
  expect(issues).toEqual([]);
  return runChecks(runner, { 'main.asm': source }, 'main.asm', specs, run, scripted);
}

const status = (report: CheckReport) =>
  Object.fromEntries(report.results.map((r) => [r.id, r.status]));

// Copies CIA 1 port A ($DC00, joystick 2) to $C000 and port B ($DC01, joystick 1) to $C001,
// forever, with the KERNAL interrupt off so it does not scan the keyboard meanwhile.
const PORTS = `
        * = $0810
        sei
loop    lda $dc00
        sta $c000
        lda $dc01
        sta $c001
        jmp loop
`;

// Scans the keyboard column of SPACE: selects line 7 in $DC00 ($7F) and stores $DC01 at $C001.
// SPACE is line 7, bit 4 (src/emulator/keyboard.ts, after the KERNAL's decode table at $EB81).
const SPACE_SCAN = `
        * = $0810
        sei
        lda #$7f
        sta $dc00
loop    lda $dc01
        sta $c001
        jmp loop
`;

// Counts frames in $C000 by waiting for raster line 250 ($D012) once per frame.
const FRAME_COUNTER = `
        * = $0810
        sei
        lda #0
        sta $c000
wait    lda $d012
        cmp #250
        bne wait
        inc $c000
leave   lda $d012
        cmp #250
        beq leave
        jmp wait
`;

const port = (id: string, address: string, equals: string, timing: object) => ({
  id,
  title: id,
  kind: 'memory',
  range: address,
  equals,
  mask: '$1f',
  ...timing,
});

describe('scripted input', () => {
  it('holds joystick 2 on $DC00 and joystick 1 on $DC01, active low, during the given frames', () => {
    const report = check(
      PORTS,
      [port('idle', '$c000', '$1f', { every: '1-30' })],
      [
        {
          id: 'joy2',
          title: 'Joystick 2 up and fire, frames 5 to 10',
          input: [{ frames: '5-10', joy2: ['up', 'fire'] }],
          checks: [
            port('before', '$c000', '$1f', { every: '1-4' }),
            // up is bit 0, fire bit 4: %01110 while held
            port('held', '$c000', '%01110', { every: '5-10' }),
            port('after', '$c000', '$1f', { every: '11-30' }),
            port('port1-idle', '$c001', '$1f', { every: '1-30' }),
          ],
        },
        {
          id: 'joy1',
          title: 'Joystick 1 left and right',
          input: [{ frames: '3-', joy1: 'left right' }],
          checks: [
            // left is bit 2, right bit 3
            port('j1', '$c001', '%10011', { every: '3-30' }),
            port('j1-port2', '$c000', '$1f', { every: '1-30' }),
          ],
        },
        {
          id: 'overlap',
          title: 'Two holds overlap',
          input: [
            { frames: '5-10', joy2: 'left' },
            { frames: '8-12', joy2: 'down' },
          ],
          checks: [
            port('o-left', '$c000', '%11011', { after: 7 }),
            port('o-both', '$c000', '%11001', { every: '8-10' }),
            port('o-down', '$c000', '%11101', { every: '11-12' }),
            port('o-none', '$c000', '$1f', { after: 13 }),
          ],
        },
      ],
    );
    expect(report.results.filter((r) => r.status !== 'pass')).toEqual([]);
    expect(report.runs?.map((r) => r.record?.outcome)).toEqual([
      'finished',
      'finished',
      'finished',
    ]);
  });

  it('presses C64 keys in the keyboard matrix, held at least 2 frames', () => {
    const space = (id: string, value: string, timing: object) => ({
      id,
      title: id,
      kind: 'memory',
      range: '$c001',
      equals: value,
      mask: '%00010000',
      ...timing,
    });
    const report = check(
      SPACE_SCAN,
      [],
      [
        {
          id: 'hold',
          title: 'Space held, frames 5 to 14',
          input: [{ frames: '5-14', keys: 'space' }],
          checks: [
            space('up-before', '$10', { every: '1-4' }),
            space('down', '$00', { every: '5-14' }),
            space('up-after', '$10', { every: '15-30' }),
          ],
        },
        {
          id: 'tap',
          title: 'Space tapped in frame 5 only',
          input: [{ frames: 5, keys: ['SPACE'] }],
          checks: [
            space('tap-down', '$00', { after: 5 }),
            // the key is held 2 machine frames, then released
            space('tap-up', '$10', { every: '8-30' }),
          ],
        },
      ],
    );
    expect(report.results.filter((r) => r.status !== 'pass')).toEqual([]);
  });

  it('starts every run from the boot snapshot, with nothing held', () => {
    const runs = [
      {
        id: 'held',
        title: 'held',
        input: [{ frames: '1-', joy2: 'fire', keys: 'a' }],
        checks: [port('fire', '$c000', '%01111', { after: 30 })],
      },
      { id: 'idle', title: 'idle', checks: [port('none', '$c000', '$1f', { every: '1-30' })] },
    ];
    expect(status(check(PORTS, [], runs))).toEqual({
      assembles: 'pass',
      fire: 'pass',
      none: 'pass',
    });
    // a run without input after one with input sees nothing held either
    expect(status(check(PORTS, [port('plain', '$c000', '$1f', { every: '1-30' })]))).toEqual({
      assembles: 'pass',
      plain: 'pass',
    });
  });
});

describe('bytes set by the test (T-088)', () => {
  // Counts $C000 up once per frame; $C001 is left alone.
  const COUNT = `
        * = $0810
        sei
        lda #0
        sta $c000
loop    lda $d012
        cmp #250
        bne loop
same    cmp $d012
        beq same
        inc $c000
        jmp loop
`;
  const mem = (id: string, range: string, equals: unknown, when: object) => ({
    id,
    title: id,
    kind: 'memory',
    range,
    equals,
    ...when,
  });

  it('stores them once, at the start of the frame, and the program goes on from there', () => {
    const runs = [
      {
        id: 'set',
        title: 'set',
        input: [{ frames: 10, set: { $c000: 100, $c001: '$aa' } }],
        checks: [
          mem('before', '$c001', 0, { after: 9 }),
          mem('stored', '$c001', '$aa', { every: '10-30' }),
          {
            id: 'counts',
            title: 'counts',
            kind: 'change',
            address: '$c000',
            amount: 1,
            every: '12-30',
          },
          mem('from-100', '$c000', 120, { by: '29-30' }),
        ],
      },
      { id: 'plain', title: 'plain', checks: [mem('not-set', '$c001', 0, { after: 30 })] },
    ];
    expect(status(check(COUNT, [], runs))).toEqual({
      assembles: 'pass',
      before: 'pass',
      stored: 'pass',
      counts: 'pass',
      'from-100': 'pass',
      'not-set': 'pass',
    });
  });

  it('rejects what it cannot store', () => {
    const run = (input: unknown) => ({
      id: 'r',
      title: 'r',
      input: [input],
      checks: [mem('c', '$c000', 0, {})],
    });
    const issues = (input: unknown) => parse([], [run(input)]).issues;
    expect(issues({ frames: '5-9', set: { $c000: 1 } })).toEqual([
      'runs[0].input[0].frames: an entry with set names one frame, such as 10',
    ]);
    expect(issues({ frames: 5, set: { $c000: 256 } })).toEqual([
      'runs[0].input[0].set.$c000: 256 is out of range (0 to 255)',
    ]);
    expect(issues({ frames: 5, set: {} })[0]).toContain('expected addresses and bytes');
    expect(issues({ frames: 5 })).toEqual([
      'runs[0].input[0]: says what is held: joy1, joy2 or keys (or what is set)',
    ]);
  });
});

describe('checks at a frame', () => {
  it('a frame is one pass of a raster-line loop: 19 656 cycles, 312 lines of 63', () => {
    const report = check(FRAME_COUNTER, [
      {
        id: 'one',
        title: 'one per frame',
        kind: 'change',
        address: '$c000',
        amount: 1,
        every: '2-30',
      },
    ]);
    expect(status(report)).toEqual({ assembles: 'pass', one: 'pass' });
  });

  it('after, every and by say which frame failed', () => {
    const report = check(FRAME_COUNTER, [
      { id: 'a', title: 'a', kind: 'memory', range: '$c000', equals: 0, after: 10 },
      { id: 'e', title: 'e', kind: 'memory', range: '$c000', equals: '$05', every: '5-9' },
      { id: 'b', title: 'b', kind: 'memory', range: '$c000', equals: '$ff', by: 12 },
      { id: 'c', title: 'c', kind: 'change', address: '$c000', amount: 2, after: 4 },
      { id: 'ok', title: 'ok', kind: 'memory', range: '$c000', equals: '$14', by: '15-25' },
    ]);
    const detail = Object.fromEntries(report.results.map((r) => [r.id, [r.status, r.detail]]));
    const n = report.run!.end.memory[0xc000]!;
    expect(n).toBeGreaterThan(25);
    expect(detail.a![0]).toBe('fail');
    expect(detail.a![1]).toMatch(/^at the end of frame 10: \$C000 is \$0[9A], expected \$00$/);
    expect(detail.e![0]).toBe('fail');
    expect(detail.e![1]).toMatch(/^at the end of frame [5-9]: \$C000 is \$0[4-9], expected \$05$/);
    expect(detail.b).toEqual([
      'fail',
      expect.stringMatching(
        /^not true at the end of any frame up to frame 12; at the end of frame 12: \$C000 is \$0[BC], expected \$FF$/,
      ),
    ]);
    expect(detail.c![1]).toMatch(
      /^at the end of frame 4: \$C000 went from \$0\d to \$0\d, expected \$0\d$/,
    );
    expect(detail.ok).toEqual(['pass', expect.stringMatching(/^true at the end of frame 2[01]$/)]);
    const b = report.results.find((r) => r.id === 'b')!;
    expect(b.expected).toBe('$C000 == $FF, at the end of some frame 1–12');
  });

  it('a check at a frame after a program returned fails and says so', () => {
    const report = check(
      '        * = $0810\n        rts\n',
      [{ id: 'late', title: 'late', kind: 'memory', range: '$c000', equals: 0, after: 5 }],
      undefined,
      { stop: 'return', frames: 10 },
    );
    expect(report.results[1]!.detail).toMatch(
      /^the run ended before frame 5: the program returned to BASIC after 0\.\d\d frames$/,
    );
  });
});

describe('the format', () => {
  it('reports mistakes with their place', () => {
    const { issues } = parse(
      [
        { id: 'c', title: 'c', kind: 'change', address: '$fb', amount: 1 },
        { id: 'd', title: 'd', kind: 'memory', range: '$fb', equals: 0, after: 3, every: '1-4' },
        { id: 'e', title: 'e', kind: 'memory', range: '$fb', equals: 0, after: 31 },
        { id: 'f', title: 'f', kind: 'returns', frames: 3, after: 2 },
        { id: 'g', title: 'g', kind: 'memory', range: '$fb', equals: 0, every: '5-' },
      ],
      [
        {
          id: 'r',
          title: 'r',
          input: [{ frames: '2-4', joy2: 'lfet' }, { frames: 1, keys: ['spcae'] }, { frames: 3 }],
          checks: [
            { id: 'c2', title: 'x', kind: 'assembles' },
            { id: 'g2', title: 'g2', kind: 'memory', range: '$fb', equals: 0, after: 2 },
          ],
        },
        {
          id: 'r',
          title: 'again',
          checks: [{ id: 'g2', title: 'dup', kind: 'memory', range: '$fb', equals: 0, after: 2 }],
        },
      ],
    );
    const expected = [
      'checks[0]: a change check compares two frames, so it needs after, every or by (e.g. every: 5-15)',
      'checks[1]: use one of after, every and by, not after and every',
      'checks[3].after: unknown key; allowed: kind, id, title, frames',
      'checks[4].every: expected frames such as 15 or "5-15", got string "5-"',
      'runs[0].input[0].joy2: expected one of up, down, left, right, fire, none, got string "lfet" (did you mean "left"?)',
      'runs[0].input[1].keys[0]: expected a C64 key such as space, a, return or f1, got string "spcae" (did you mean "space"?)',
      'runs[0].input[2]: says what is held: joy1, joy2 or keys (or what is set)',
      "runs[0].checks[0].kind: a scripted run has no assembles check (the exercise's checks have one)",
      'runs[1].id: "r" is used by another run',
      'runs[1].checks[0].id: "g2" is used by another check',
      'checks[2].after: frame 31 is later than the run lasts (frames: 30)',
    ];
    expect(issues).toEqual(expect.arrayContaining(expected));
    expect(issues).toHaveLength(expected.length);
  });
});
