// The text, count and ink conditions (added for modules 0-2, T-010), on the real emulator.
import { beforeAll, describe, expect, it } from 'vitest';
import { runChecks, type CheckReport, type CheckResult } from './evaluate';
import type { ProgramRunner } from './runner';
import { nodeRunner } from './runner-node';
import { DEFAULT_RUN, parseChecks } from './spec';
import { Issues } from './schema';
import { colourText, screenCodeText } from './format';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

function check(source: string, checks: unknown[]): CheckReport {
  const issues = new Issues();
  const specs = parseChecks(checks, DEFAULT_RUN, 'checks', issues);
  expect(issues.list).toEqual([]);
  return runChecks(runner, { 'main.asm': source }, 'main.asm', specs, DEFAULT_RUN);
}

function only(report: CheckReport): CheckResult {
  expect(report.results).toHaveLength(2);
  return report.results[1]!;
}

function problems(checks: unknown[]): string[] {
  const issues = new Issues();
  parseChecks(checks, DEFAULT_RUN, 'checks', issues);
  return issues.list;
}

// "HI" at the top left, H yellow.
const HI = `
        * = $0810
        .enc "screen"
        lda #'h'
        sta $0400
        lda #'i'
        sta $0401
        lda #$07
        sta $d800
        rts
`;

describe('format helpers', () => {
  it('names colours and shows screen codes', () => {
    expect(colourText(0x07)).toBe('$07 (yellow)');
    expect(colourText(0xfe)).toBe('$0E (light blue)');
    expect([0x00, 0x08, 0x1a, 0x20, 0x21, 0x39, 0x1c].map(screenCodeText).join('')).toBe('@HZ !9£');
    expect(screenCodeText(0x51)).toBe('{$51}');
  });
});

describe('text', () => {
  const text = (equals: string, at = '$0400') => ({
    id: 't',
    title: 'T',
    kind: 'text',
    at,
    equals,
  });

  it('passes when screen memory holds the text', () => {
    expect(only(check(HI, [text('hi')]))).toMatchObject({
      status: 'pass',
      expected: '$0400–$0401 reads "HI"',
    });
  });

  it('says what the screen reads instead', () => {
    expect(only(check(HI, [text('ho!')])).detail).toBe(
      '$0400–$0402 (row 0, columns 0–2) reads "HI ", expected "HO!"; $0401 (row 0, column 1) is $09, expected $0F; $0402 (row 0, column 2) is $20, expected $21',
    );
  });

  it('rejects capitals and characters without a screen code', () => {
    expect(problems([text('Hi')])).toEqual([
      'checks[0].equals: write letters in lower case ("hi"): as with .text under .enc "screen", lower-case letters are the capitals the C64 shows',
    ]);
    expect(problems([text('ä')])).toEqual([
      'checks[0].equals: "ä" has no screen code; check such cells with a memory check',
    ]);
  });
});

describe('count', () => {
  const letters = { id: 'c', title: 'C', kind: 'count', range: '$0400-$0427', values: '$01-$1a' };

  it('counts cells holding a value in a range', () => {
    expect(only(check(HI, [{ ...letters, min: 2 }]))).toMatchObject({
      status: 'pass',
      expected: 'at least 2 of $0400–$0427 hold $01–$1A',
    });
    expect(only(check(HI, [{ ...letters, min: 3 }])).detail).toBe(
      '$0400–$0427 (row 0, columns 0–39): 2 cells hold $01–$1A, expected at least 3',
    );
    expect(only(check(HI, [{ ...letters, max: 1 }])).detail).toBe(
      '$0400–$0427 (row 0, columns 0–39): 2 cells hold $01–$1A, expected at most 1',
    );
    expect(only(check(HI, [{ ...letters, min: 2, max: 2 }])).expected).toBe(
      'exactly 2 of $0400–$0427 hold $01–$1A',
    );
  });

  it('needs a bound', () => {
    expect(problems([letters])).toEqual(['checks[0]: count needs min, max or both']);
  });
});

describe('ink', () => {
  const ink = (equals: number, range = '$0400-$0427') => ({
    id: 'i',
    title: 'I',
    kind: 'ink',
    range,
    equals,
  });

  it('checks the colour of every character that is not a space', () => {
    expect(only(check(HI, [ink(7, '$0400')]))).toMatchObject({
      status: 'pass',
      expected: 'characters in $0400 are $07 (yellow)',
    });
    expect(only(check(HI, [ink(7)])).detail).toBe(
      '1 of 2 characters has the wrong colour; $0401 (row 0, column 1) is $0E (light blue), expected $07 (yellow)',
    );
  });

  it('must look at screen memory', () => {
    expect(problems([ink(7, '$d800-$d827')])).toEqual([
      'checks[0].range: must be inside screen memory ($0400-$07E7)',
    ]);
  });
});

describe('within', () => {
  it('takes the new conditions', () => {
    const r = check(HI, [
      {
        id: 'w',
        title: 'W',
        kind: 'within',
        frames: 1,
        check: { kind: 'text', at: '$0400', equals: 'hi' },
      },
    ]);
    expect(only(r).status).toBe('pass');
  });
});
