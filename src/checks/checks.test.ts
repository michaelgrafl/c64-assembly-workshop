// Every check kind, passing and failing, on the real emulator.
import { beforeAll, describe, expect, it } from 'vitest';
import { runChecks, type CheckReport, type CheckResult } from './evaluate';
import type { ProgramRunner } from './runner';
import { nodeRunner } from './runner-node';
import { DEFAULT_RUN, parseChecks, type RunOptions } from './spec';
import { Issues } from './schema';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

/** Run `source` (as main.asm) against checks written as in a lesson file. */
function check(source: string, checks: unknown[], options: Partial<RunOptions> = {}): CheckReport {
  const run = { ...DEFAULT_RUN, ...options };
  const issues = new Issues();
  const specs = parseChecks(checks, run, 'checks', issues);
  expect(issues.list).toEqual([]);
  return runChecks(runner, { 'main.asm': source }, 'main.asm', specs, run);
}

/** The result of the single check under test (the implicit assembles check is first). */
function only(report: CheckReport): CheckResult {
  expect(report.results[0]!.kind).toBe('assembles');
  expect(report.results).toHaveLength(2);
  return report.results[1]!;
}

// The lesson 2.3 program (design/mockups/1-lesson.html).
const ROW = `
        * = $0810
start:  ldx #$00
loop:   lda #$51
        sta $0400,x
        inx
        cpx #40
        bne loop
        rts
`;

// The lesson 2.4 bug (design/mockups/2-debug-tutor.html): colours $D801-$D828 instead of $D800-$D827.
const COLOUR_BUG = `
        * = $0810
        ldx #40
colour: lda #$01
        sta $d800,x
        dex
        bne colour
        rts
`;

const ROW_FILLED = {
  id: 'row',
  title: 'Top row',
  kind: 'memory',
  range: '$0400-$0427',
  equals: '$51',
};

describe('assembles', () => {
  it('passes with the size and address of the learner code', () => {
    const r = check(ROW, [ROW_FILLED]);
    expect(r.results[0]).toMatchObject({
      id: 'assembles',
      status: 'pass',
      detail: '13 bytes at $0810',
    });
  });

  it('fails with the first error and its line, and skips the other checks', () => {
    const r = check(ROW.replace('lda #$51', 'lad #$51'), [ROW_FILLED]);
    expect(r.results[0]!.status).toBe('fail');
    expect(r.results[0]!.detail).toMatch(/^main\.asm line 4: .*lad/);
    expect(r.results[1]).toMatchObject({
      status: 'skipped',
      detail: 'needs a program that assembles',
    });
    expect(r.run).toBeNull();
    expect(r.passed).toBe(false);
  });

  it('fails when nothing is assembled at the entry address', () => {
    const r = check(ROW.replace('$0810', '$0900'), [ROW_FILLED]);
    expect(r.results[0]).toMatchObject({ status: 'fail' });
    expect(r.results[0]!.detail).toContain('nothing is assembled at $0810');
  });

  it('can be listed explicitly with its own title', () => {
    const r = check(ROW, [{ id: 'asm', title: 'Builds', kind: 'assembles' }, ROW_FILLED]);
    expect(r.results.map((x) => x.id)).toEqual(['asm', 'row']);
  });
});

describe('memory', () => {
  it('passes when every cell matches', () => {
    const r = check(ROW, [ROW_FILLED]);
    expect(only(r)).toMatchObject({ status: 'pass', expected: '$0400–$0427 == $51' });
    expect(r.passed).toBe(true);
  });

  it('fails with the count of correct cells and the wrong ones', () => {
    const r = check(COLOUR_BUG, [
      { id: 'white', title: 'Top row is white', kind: 'memory', range: '$d800-$d827', equals: 1 },
    ]);
    expect(only(r)).toMatchObject({
      status: 'fail',
      detail:
        '39 of 40 cells correct; $D800 (row 0, column 0) is $0E (light blue), expected $01 (white)',
    });
  });

  it('merges neighbouring cells with the same values into one run', () => {
    const r = check(ROW.replace('cpx #40', 'cpx #35'), [ROW_FILLED]);
    expect(only(r).detail).toBe(
      '35 of 40 cells correct; $0423–$0427 (row 0, columns 35–39) are all $20, expected $51',
    );
  });

  it('describes at most three runs of wrong cells', () => {
    // Stores 1 at even and 0 at odd addresses $C000-$C009.
    const src = `* = $0810
        ldx #0
loop:   txa
        and #1
        eor #1
        sta $c000,x
        inx
        cpx #10
        bne loop
        rts
`;
    const r = check(src, [
      { id: 'z', title: 'Zeroes', kind: 'memory', range: '$c000-$c009', equals: 0 },
    ]);
    expect(only(r).detail).toBe(
      '5 of 10 cells correct; $C000 is $01, expected $00; $C002 is $01, expected $00; ' +
        '$C004 is $01, expected $00; and 2 more cells',
    );
  });

  it('compares a list of bytes', () => {
    const src = '* = $0810\n lda #8\n sta $c000\n lda #9\n sta $c001\n rts\n';
    const pass = check(src, [
      { id: 'm', title: 'm', kind: 'memory', range: '$c000-$c001', equals: [8, 9] },
    ]);
    expect(only(pass).status).toBe('pass');
    const fail = check(src, [
      { id: 'm', title: 'm', kind: 'memory', range: '$c000-$c001', equals: [8, 10] },
    ]);
    expect(only(fail).detail).toBe('1 of 2 cells correct; $C001 is $09, expected $0A');
  });

  it('compares only the low nibble of colour registers', () => {
    // $D020 reads back with the unused high bits set ($F2), but only bits 0-3 hold the colour.
    const src = '* = $0810\n lda #2\n sta $d020\n rts\n';
    const pass = check(src, [
      { id: 'b', title: 'Border red', kind: 'memory', range: '$d020', equals: 2 },
    ]);
    expect(only(pass).status).toBe('pass');
    const fail = check(src, [
      { id: 'b', title: 'Border', kind: 'memory', range: '$d020', equals: 5 },
    ]);
    expect(only(fail).detail).toBe('$D020 is $02 (red), expected $05 (green)');
    expect(only(fail).expected).toBe('$D020 == $05 (green)');
    const masked = check(src, [
      { id: 'b', title: 'Raw', kind: 'memory', range: '$d020', equals: '$f2', mask: '$ff' },
    ]);
    expect(only(masked).status).toBe('pass');
    // with a mask other than $0F the value is not (only) a colour: no name (T-020)
    const maskedFail = check(src, [
      { id: 'b', title: 'Raw', kind: 'memory', range: '$d020', equals: '$f5', mask: '$ff' },
    ]);
    expect(only(maskedFail).detail).toBe('$D020 is $F2, expected $F5');
    expect(only(maskedFail).expected).toBe('$D020 == $F5');
  });
});

describe('unchanged', () => {
  it('passes when only the allowed cells changed', () => {
    const r = check(ROW, [
      { id: 'rest', title: 'Nothing else', kind: 'unchanged', range: '$0428-$07e7' },
    ]);
    expect(only(r)).toMatchObject({
      status: 'pass',
      expected: '$0428–$07E7 unchanged since start',
    });
  });

  it('honours except', () => {
    const r = check(ROW, [
      {
        id: 'rest',
        title: 'Screen',
        kind: 'unchanged',
        range: '$0400-$07e7',
        except: '$0400-$0427',
      },
    ]);
    expect(only(r).status).toBe('pass');
  });

  it('fails with the changed cell, where it is, and its old and new value', () => {
    const r = check(COLOUR_BUG, [
      { id: 'rest', title: 'Nothing else changed', kind: 'unchanged', range: '$d828-$dbe7' },
    ]);
    expect(only(r)).toMatchObject({
      status: 'fail',
      detail: '$D828 (row 1, column 0) changed from $0E (light blue) to $01 (white)',
    });
  });
});

describe('register and flag', () => {
  it('checks a register at the end of the run', () => {
    expect(
      only(check(ROW, [{ id: 'x', title: 'X', kind: 'register', register: 'x', equals: '$28' }]))
        .status,
    ).toBe('pass');
    expect(
      only(check(ROW, [{ id: 'x', title: 'X', kind: 'register', register: 'x', equals: '$27' }])),
    ).toMatchObject({
      status: 'fail',
      detail: 'X is $28, expected $27',
    });
  });

  it('checks a flag', () => {
    // cpx #40 with X = 40: Z set, and C set because X >= 40 (6502 CPX, masswerk instruction set).
    expect(
      only(check(ROW, [{ id: 'z', title: 'Z', kind: 'flag', flag: 'z', set: true }])).status,
    ).toBe('pass');
    expect(
      only(check(ROW, [{ id: 'c', title: 'C', kind: 'flag', flag: 'c', set: false }])),
    ).toMatchObject({
      status: 'fail',
      detail: 'Carry flag (C) is set, expected clear',
    });
  });

  it('adds why the run ended early to a failing state check', () => {
    const r = check(
      '* = $0810\nloop: inc $d020\n jmp loop\n',
      [{ id: 'x', title: 'X', kind: 'register', register: 'x', equals: 1 }],
      { frames: 2 },
    );
    expect(only(r).detail).toMatch(
      /^X is \$.., expected \$01 \(the program was still running after 2 frames, at \$081[0-3] \(main\.asm line [23]\)\)$/,
    );
  });
});

describe('returns', () => {
  it('passes when the program returns to BASIC in time', () => {
    const r = check(ROW, [{ id: 'rts', title: 'Returns', kind: 'returns', frames: 1 }]);
    expect(only(r)).toMatchObject({ status: 'pass', expected: 'within 1 frame' });
    expect(r.run?.outcome).toBe('returned');
  });

  it('fails when the program never returns, saying where it is', () => {
    const r = check(
      '* = $0810\nloop: jmp loop\n',
      [{ id: 'rts', title: 'Returns', kind: 'returns', frames: 1 }],
      {
        frames: 3,
      },
    );
    expect(only(r)).toMatchObject({
      status: 'fail',
      detail: 'the program was still running after 3 frames, at $0810 (main.asm line 2)',
    });
  });

  it('fails when it returns too late', () => {
    // Two nested 256-step loops: about 330 000 cycles, over 16 frames.
    const slow =
      '* = $0810\n ldy #0\nouter: ldx #0\ninner: dex\n bne inner\n dey\n bne outer\n rts\n';
    const r = check(slow, [{ id: 'rts', title: 'Returns', kind: 'returns', frames: 1 }]);
    expect(only(r).status).toBe('fail');
    expect(only(r).detail).toMatch(/^returned after 1\d\.\d\d frames|^returned after 1\d frames/);
  });

  it('reports a crash on a JAM opcode', () => {
    const r = check('* = $0810\n nop\n .byte $02\n', [
      { id: 'rts', title: 'Returns', kind: 'returns', frames: 1 },
    ]);
    expect(only(r).status).toBe('fail');
    expect(only(r).detail).toMatch(/^the CPU crashed on a JAM opcode near \$081[12]/);
  });
});

describe('cycles', () => {
  it('passes within the budget and fails over it', () => {
    const pass = check(ROW, [{ id: 'cyc', title: 'Fast', kind: 'cycles', max: 2000 }]);
    expect(only(pass).status).toBe('pass');
    const cycles = pass.run!.cycles;
    // 2 (ldx) + 40 x (2 + 5 + 2 + 2) + 39 x 3 + 2 (bne taken/not) + 6 (rts) = 567, plus VIC-II steals
    // and KERNAL interrupts, so the exact count is not asserted here.
    expect(cycles).toBeGreaterThanOrEqual(567);
    const fail = check(ROW, [{ id: 'cyc', title: 'Fast', kind: 'cycles', max: 100 }]);
    expect(only(fail).detail).toBe(`took ${cycles} cycles, ${cycles - 100} over the budget of 100`);
  });

  it('is deterministic', () => {
    const a = check(ROW, [{ id: 'cyc', title: 'Fast', kind: 'cycles', max: 2000 }]).run!.cycles;
    const b = check(ROW, [{ id: 'cyc', title: 'Fast', kind: 'cycles', max: 2000 }]).run!.cycles;
    expect(a).toBe(b);
  });
});

describe('uses and avoids', () => {
  it('uses: passes with the lines, fails when absent', () => {
    expect(
      only(check(ROW, [{ id: 'u', title: 'u', kind: 'uses', instruction: 'INX' }])),
    ).toMatchObject({
      status: 'pass',
      detail: 'line 6: inx',
    });
    expect(
      only(check(ROW, [{ id: 'u', title: 'u', kind: 'uses', instruction: 'dex' }])),
    ).toMatchObject({
      status: 'fail',
      detail: 'your program never uses dex',
    });
  });

  it('avoids: fails with the lines that use it', () => {
    expect(
      only(check(ROW, [{ id: 'a', title: 'a', kind: 'avoids', instruction: 'dex' }])).status,
    ).toBe('pass');
    expect(
      only(check(ROW, [{ id: 'a', title: 'a', kind: 'avoids', instruction: 'inx' }])),
    ).toMatchObject({
      status: 'fail',
      detail: 'line 6 uses inx',
    });
  });
});

describe('within', () => {
  const BORDER_LATER = `
        * = $0810
        ldy #50         ; 50 x 256 x 5 cycles: about 3.3 frames, then the border turns red
wait:   ldx #0
w2:     dex
        bne w2
        dey
        bne wait
        lda #2
        sta $d020
loop:   jmp loop
`;
  const red = { kind: 'memory', range: '$d020', equals: 2 };

  it('passes when the condition holds at a frame boundary in time', () => {
    const r = check(
      BORDER_LATER,
      [{ id: 'red', title: 'Border turns red', kind: 'within', frames: 5, check: red }],
      {
        frames: 5,
        stop: 'frames',
      },
    );
    expect(only(r)).toMatchObject({
      status: 'pass',
      expected: '$D020 == $02 (red) within 5 frames',
    });
    expect(only(r).detail).toMatch(/^true after frame [1-4]$/);
    expect(r.run?.outcome).toBe('finished');
  });

  it('fails when it does not hold in time', () => {
    const r = check(
      BORDER_LATER,
      [{ id: 'red', title: 'Border turns red', kind: 'within', frames: 1, check: red }],
      {
        frames: 5,
        stop: 'frames',
      },
    );
    expect(only(r).status).toBe('fail');
    expect(only(r).detail).toBe(
      'not true at any frame up to frame 1; last seen: $D020 is $0E (light blue), expected $02 (red)',
    );
  });
});

describe('runner', () => {
  it('counts executions, also when interrupts arrive at a counted instruction', () => {
    const slow =
      '* = $0810\n ldy #50\nouter: ldx #0\ninner: dex\n bne inner\n dey\n bne outer\n rts\n';
    const r = check(slow, [{ id: 'rts', title: 'Returns', kind: 'returns', frames: 50 }]);
    const inner = r.program.labels['inner']!;
    const outer = r.program.labels['outer']!;
    // ~64 000 cycles: the KERNAL's 60 Hz timer interrupt (CIA 1) fires several times meanwhile.
    const run = runner.run(r.program.prg!, DEFAULT_RUN, { count: [inner, outer, 0x0810] });
    expect(run.outcome).toBe('returned');
    expect(run.executions.get(inner)).toBe(50 * 256);
    expect(run.executions.get(outer)).toBe(50);
    expect(run.executions.get(0x0810)).toBe(1);
    // The counted run takes as many cycles as the plain one: counting does not disturb timing.
    expect(run.cycles).toBe(r.run!.cycles);
  });

  it('starts every run from the same state', () => {
    const r1 = check(ROW, [ROW_FILLED]).run!;
    check(COLOUR_BUG, [ROW_FILLED]);
    const r2 = check(ROW, [ROW_FILLED]).run!;
    expect(r2.start).toEqual(r1.start);
    expect(r2.end.memory).toEqual(r1.end.memory);
    expect(r2.end.cpu).toEqual(r1.end.cpu);
  });

  it('enters the program from BASIC with the SYS return address on the stack', () => {
    const r = check(ROW, [ROW_FILLED]).run!;
    // At the end of a returned run the CPU is back in BASIC ROM ($A000-$BFFF / $E000-$FFFF).
    expect(r.end.cpu.pc).toBeGreaterThanOrEqual(0xa000);
    expect(r.outcome).toBe('returned');
  });
});
