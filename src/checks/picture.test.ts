// T-085: the `picture` check kind, and the geometry it rests on, measured in the emulator.
import { beforeAll, describe, expect, it } from 'vitest';
import { FIRST_VISIBLE_LINE, SCREEN_HEIGHT, SCREEN_WIDTH } from '../emulator/machine';
import { WINDOW_LEFT, pictureLine, runChecks } from './evaluate';
import { assembleProgram } from './program';
import type { ProgramRunner } from './runner';
import { nodeRunner } from './runner-node';
import { Issues } from './schema';
import { DEFAULT_RUN, PICTURE_LINES, WINDOW_LINES, parseChecks, type RunOptions } from './spec';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const FRAMES: RunOptions = { ...DEFAULT_RUN, stop: 'frames', frames: 6 };
const build = (source: string) => {
  const p = assembleProgram({ 'main.asm': source }, 'main.asm', 0x0810);
  expect(p.diagnostics).toEqual([]);
  return p;
};

/** Border red, background green, an empty screen, forever. */
const PLAIN = `
        * = $0810
        lda #2
        sta $d020
        lda #5
        sta $d021
        lda #$20
        ldx #0
fill:   sta $0400,x
        sta $0500,x
        sta $0600,x
        sta $06e8,x
        inx
        bne fill
stay:   jmp stay
`;

/** A raster interrupt at line 100 makes border and background white, one at line 180 black. */
const SPLIT = `
        * = $0810
        sei
        lda #$7f
        sta $dc0d
        lda $dc0d
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        lda #100
        sta $d012
        lda $d011
        and #$7f
        sta $d011
        lda #1
        sta $d01a
        cli
stay:   jmp stay
irq:    lda #1
        sta $d019
        lda $d012
        cmp #140
        bcs low
        lda #1
        sta $d020
        sta $d021
        lda #180
        sta $d012
        jmp $ea81
low:    lda #0
        sta $d020
        sta $d021
        lda #100
        sta $d012
        jmp $ea81
`;

describe('the picture', () => {
  it('shows raster lines 15 to 286; the 320 screen columns start at picture column 32', () => {
    expect(PICTURE_LINES).toEqual({
      first: FIRST_VISIBLE_LINE,
      last: FIRST_VISIBLE_LINE + SCREEN_HEIGHT - 1,
    });
    runner.run(build(PLAIN).prg!, FRAMES, { picture: true });
    const picture = runner.machine.framebufferIndexed();
    const row = (line: number) => [
      ...picture.subarray((line - FIRST_VISIBLE_LINE) * SCREEN_WIDTH).subarray(0, SCREEN_WIDTH),
    ];
    // Inside the window: border, 320 pixels of background, border.
    for (const line of [WINDOW_LINES.first, 150, WINDOW_LINES.last]) {
      const r = row(line);
      expect(r.indexOf(5)).toBe(WINDOW_LEFT);
      expect(r.lastIndexOf(5)).toBe(WINDOW_LEFT + 319);
      expect(r.slice(WINDOW_LEFT, WINDOW_LEFT + 320).every((c) => c === 5)).toBe(true);
    }
    // The lines next to the window are all border.
    for (const line of [WINDOW_LINES.first - 1, WINDOW_LINES.last + 1]) {
      expect(row(line).every((c) => c === 2)).toBe(true);
    }
    expect(pictureLine(picture, 150)).toEqual({ border: [2], screen: 5 });
  });

  it('a raster split: whole lines well inside a zone are one colour, the line of the change is not', () => {
    runner.run(build(SPLIT).prg!, { ...FRAMES, frames: 8 }, { picture: true });
    const picture = runner.machine.framebufferIndexed();
    for (const line of [60, 98, 182, 250, 280]) {
      expect(pictureLine(picture, line), `line ${line}`).toMatchObject({ border: [0] });
    }
    for (const line of [102, 140, 178]) {
      expect(pictureLine(picture, line), `line ${line}`).toEqual({ border: [1], screen: 1 });
    }
    // The interrupt comes at the start of line 100 and the handler takes a while to store: the
    // colour changes somewhere on line 100 or 101 (two colours on that line).
    const changing = [99, 100, 101].filter((l) => pictureLine(picture, l).border.length > 1);
    expect(changing.length).toBeGreaterThanOrEqual(1);
  });
});

describe('picture checks', () => {
  const RUN: RunOptions = { ...FRAMES, frames: 8 };
  const parse = (yaml: unknown[]) => {
    const issues = new Issues();
    const specs = parseChecks(yaml, RUN, 'checks', issues);
    return { specs, issues: issues.list };
  };
  const run = (source: string, yaml: unknown[]) => {
    const { specs, issues } = parse(yaml);
    expect(issues).toEqual([]);
    return runChecks(runner, { 'main.asm': source }, 'main.asm', specs, RUN);
  };

  it('passes for the right colours and says what it saw otherwise', () => {
    const r = run(SPLIT, [
      { id: 'top', title: 't', kind: 'picture', line: 60, equals: 0 },
      { id: 'mid', title: 't', kind: 'picture', line: 140, equals: 1, where: 'border' },
      { id: 'mid-screen', title: 't', kind: 'picture', line: 140, where: 'screen', equals: 1 },
      { id: 'wrong', title: 't', kind: 'picture', line: 140, equals: 2 },
      { id: 'wrong-screen', title: 't', kind: 'picture', line: 60, where: 'screen', equals: 1 },
      { id: 'timed', title: 't', kind: 'picture', line: 140, equals: 1, after: 6 },
    ]);
    const by = Object.fromEntries(r.results.map((x) => [x.id, x] as const));
    expect(by.top!.status).toBe('pass');
    expect(by.mid!.status).toBe('pass');
    expect(by['mid-screen']!.status).toBe('pass');
    expect(by.timed!.status).toBe('pass');
    expect(by.wrong!.status).toBe('fail');
    expect(by.wrong!.detail).toContain(
      'at raster line 140 the border is $01 (white), expected $02 (red)',
    );
    expect(by['wrong-screen']!.detail).toContain(
      'at raster line 60 the screen is $00 (black), expected $01 (white)',
    );
  });

  it('rejects a line outside the picture, and a screen check on a border line', () => {
    const bad = parse([
      { id: 'a', title: 't', kind: 'picture', line: 300, equals: 1 },
      { id: 'b', title: 't', kind: 'picture', line: 30, where: 'screen', equals: 1 },
      { id: 'c', title: 't', kind: 'picture', line: 100, where: 'sky', equals: 1 },
    ]);
    expect(bad.issues.length).toBe(3);
    expect(bad.issues.join('\n')).toContain('the screen is on raster lines 51 to 250');
  });
});
