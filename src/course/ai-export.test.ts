import { loadFixtures } from './fixtures';
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble } from '../assembler';
import type { CheckResult, CheckSpec, ProgramRunner } from '../checks';
import { nodeRunner } from '../checks/runner-node';
import {
  AI_EXPORT_LIMITS,
  aiChatExport,
  exerciseExportInput,
  type AiExportInput,
  type AiMode,
  type TraceEntry,
} from './ai-export';
import { runCheckRequest } from './check-service';
import { loadCourse } from './content';
import type { Lesson } from './lesson';
import { emptyExerciseProgress, type ExerciseProgress } from './progress';

const lessons = loadCourse();
const l24 = lessons.find((l) => l.id === '2.4')!;
const starter = l24.files['colour.asm']!;
const solution = l24.files['colour-fixed.asm']!;
const snap = (name: string) => `./__snapshots__/ai-export/${name}.md`;

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

function make(
  code: string,
  opts: { mode?: AiMode; ep?: Partial<ExerciseProgress>; trace?: TraceEntry[] } = {},
) {
  const response = runCheckRequest(runner, lessons, {
    lesson: '2.4',
    step: 'make',
    code,
    measure: false,
  });
  return exerciseExportInput({
    mode: opts.mode ?? 'hints',
    lesson: l24,
    step: 'make',
    code,
    ep: { ...emptyExerciseProgress(), attempts: 1, ...opts.ep },
    response,
    trace: opts.trace,
  });
}

describe('aiChatExport snapshots', () => {
  it('a failing exercise (2.4 Make starter, one hint revealed)', async () => {
    const text = aiChatExport(make(starter, { ep: { hints: [0] } }));
    await expect(text).toMatchFileSnapshot(snap('failing'));
    expect(text).toContain('- FAIL: Top row is white');
    expect(text).toContain('$D800: 0E 01 01');
  });

  it('a passing exercise (2.4 Make reference solution)', async () => {
    const text = aiChatExport(make(solution));
    await expect(text).toMatchFileSnapshot(snap('passing'));
    expect(text).toContain('Checks: 6 of 6 pass');
    expect(text).not.toContain('FAIL');
  });

  it('an assembly error, asking for the answer', async () => {
    const code = starter.replace('bne colour', 'bne colr');
    const text = aiChatExport(make(code, { mode: 'answer' }));
    await expect(text).toMatchFileSnapshot(snap('assembly-error'));
    expect(text).toContain('colour.asm line 15 (`bne colr`): error:');
    expect(text).not.toContain('## Machine state');
  });

  it('no lesson: the free workbench, with a trace', async () => {
    const files = {
      'main.asm': [
        '        * = $c000',
        'start:  lda #$02',
        '        sta $d020',
        '        rts',
        '',
      ].join('\n'),
    };
    const program = assemble(files, 'main.asm');
    const memory = new Uint8Array(0x10000);
    const trace: TraceEntry[] = [
      {
        pc: 0xc000,
        instruction: 'lda #$02',
        a: 2,
        x: 0,
        y: 0,
        flags: 0x20,
        source: 'main.asm line 2',
      },
      {
        pc: 0xc002,
        instruction: 'sta $d020',
        a: 2,
        x: 0,
        y: 0,
        flags: 0x20,
        source: 'main.asm line 3',
      },
    ];
    const text = aiChatExport({
      mode: 'hints',
      files,
      main: 'main.asm',
      program,
      startedWith: 'SYS 49152',
      machine: {
        when: 'paused at $C005',
        cpu: { a: 2, x: 0, y: 0, sp: 0xf6, pc: 0xc005, flags: 0x20, cycles: 0, atBoundary: true },
        memory,
      },
      trace,
    });
    await expect(text).toMatchFileSnapshot(snap('no-lesson'));
    expect(text).not.toContain('## Lesson');
    expect(text).not.toContain('Checks:');
  });
});

describe('aiChatExport content rules', () => {
  it('never contains the reference solution or unrevealed hints', () => {
    const text = aiChatExport(
      make(starter, { ep: { hints: [0], attempts: 5, solutionSeen: true } }),
    );
    expect(text).not.toContain('$d7ff');
    const e = l24.exercises.make!;
    expect(text).toContain(e.hints[0]!.text.slice(0, 40));
    for (const h of e.hints.slice(1)) expect(text).not.toContain(h.text.slice(0, 40));
  });

  it('leaves the trace out when there is none', () => {
    expect(aiChatExport(make(starter, { trace: [] }))).not.toContain('instructions executed');
    expect(aiChatExport(make(starter))).not.toContain('instructions executed');
  });

  it('marks results of older code and drops their machine state', () => {
    const response = runCheckRequest(runner, lessons, {
      lesson: '2.4',
      step: 'make',
      code: starter,
      measure: false,
    });
    const text = aiChatExport(
      exerciseExportInput({
        mode: 'hints',
        lesson: l24,
        step: 'make',
        code: solution,
        ep: emptyExerciseProgress(),
        response,
      }),
    );
    expect(text).toContain('I have changed the code since');
    expect(text).not.toContain('## Machine state');
  });

  it('says so when the checks have not run, and uses saved results after a reload', () => {
    const ep = emptyExerciseProgress();
    const args = { mode: 'hints' as const, lesson: l24, step: 'make' as const, code: starter, ep };
    expect(aiChatExport(exerciseExportInput({ ...args, response: null }))).toContain(
      "I haven't run the checks yet",
    );
    const results: CheckResult[] = [
      {
        id: 'white',
        title: 'Top row is white',
        kind: 'memory',
        status: 'fail',
        expected: 'x',
        detail: 'y',
      },
    ];
    const text = aiChatExport(
      exerciseExportInput({ ...args, ep: { ...ep, results }, response: null }),
    );
    expect(text).toContain('- FAIL: Top row is white (requires x): y');
    expect(text).toContain('I may have changed the code since');
  });

  it('stays short for a 300-line program with 10 failing checks over big ranges', () => {
    const code = Array.from({ length: 300 }, (_, i) => `        lda #${i & 0xff}`).join('\n');
    const files = { 'big.asm': `        * = $0810\n${code}\n        rts\n` };
    const checks: CheckSpec[] = Array.from({ length: 10 }, (_, i) => ({
      id: `c${i}`,
      title: `Check ${i}`,
      kind: 'memory',
      range: { start: 0x0400 + i * 100, end: 0x0400 + i * 100 + 99 },
      equals: 0x51,
    }));
    const results: CheckResult[] = checks.map((c) => ({
      id: c.id,
      title: c.title,
      kind: c.kind,
      status: 'fail',
      expected: '…',
      detail: 'wrong',
    }));
    const input: AiExportInput = {
      mode: 'hints',
      lesson: {
        id: '9.9',
        title: 'Capstone',
        stepTitle: 'Make',
        task: 'Write Breakout.',
        checks,
        revealedHints: [],
      },
      files,
      main: 'big.asm',
      program: assemble(files, 'big.asm'),
      startedWith: 'RUN',
      results: { results, outcome: 'returned', cycles: 1000 },
      machine: {
        when: 'at the end',
        cpu: { a: 0, x: 0, y: 0, sp: 0xff, pc: 0, flags: 0, cycles: 0, atBoundary: true },
        memory: new Uint8Array(0x10000),
        start: new Uint8Array(0x10000),
      },
    };
    const text = aiChatExport(input);
    const rows = text.split('\n').filter((l) => /^\$[0-9A-F]{4}: /.test(l));
    expect(rows.length).toBe(AI_EXPORT_LIMITS.rows);
    const outsideCode = text.length - files['big.asm'].length;
    expect(outsideCode).toBeLessThan(4000);
  });

  it('includes files the main file includes, and only those', () => {
    const lesson: Lesson = {
      ...l24,
      files: {
        ...l24.files,
        'colour.asm': '        * = $0810\n        .include "consts.asm"\n        rts\n',
        'consts.asm': 'WHITE = 1\n',
      },
    };
    const input = exerciseExportInput({
      mode: 'hints',
      lesson,
      step: 'make',
      code: lesson.files['colour.asm']!,
      ep: emptyExerciseProgress(),
      response: null,
    });
    const text = aiChatExport(input);
    expect(text).toContain('`consts.asm`:');
    expect(text).toContain('(main file)');
    expect(text).not.toContain('countdown.asm');
  });

  it('lists every file of a multi-file exercise, the library marked read-only (T-071)', () => {
    const l290 = loadFixtures().find((l) => l.id === '2.90')!;
    const text = aiChatExport(
      exerciseExportInput({
        mode: 'hints',
        lesson: l290,
        step: 'make',
        code: { 'rows.asm': l290.files['rows.asm']!, 'fill.asm': '; mine\n', 'spare.asm': '; x\n' },
        ep: emptyExerciseProgress(),
        response: null,
      }),
    );
    expect(text).toContain('## My code (4 files)');
    expect(text).toContain('`rows.asm` (main file):');
    expect(text).toContain('`spare.asm`:');
    expect(text).toContain('`names.asm` (provided by the course, read-only):');
    expect(text).not.toContain('fill-solution');
    expect(text.indexOf('`fill.asm`')).toBeLessThan(text.indexOf('`spare.asm`'));
  });
});
