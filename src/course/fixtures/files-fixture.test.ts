// The T-071 fixture lesson: an exercise in several files, one of them a read-only library, and a
// multi-file reference solution (ADR-0019).
import { beforeAll, describe, expect, it } from 'vitest';
import type { Mnemonic } from '../../assembler';
import type { ProgramRunner } from '../../checks';
import { nodeRunner } from '../../checks/runner-node';
import { assembleExercise, runCheckRequest } from '../check-service';
import { checkExercise, checkSolution } from '../exercise';
import type { Lesson } from '../lesson';
import { parseLesson } from '../parse';
import {
  emptyProgress,
  exerciseFiles,
  filesFor,
  lessonProgress,
  setFiles,
  updateLesson,
} from '../progress';
import { loadFixtures } from '.';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const lesson = loadFixtures().find((l) => l.id === '2.90')!;
const FILL = `fill:   ldx #0
        lda #$51
loop:   sta SCREEN,x
        inx
        cpx #40
        bne loop
        rts
`;

describe('fixture lesson 2.90 (several files)', () => {
  it('parses files, library and solutionFiles', () => {
    expect(lesson.exercises.run).toMatchObject({
      starter: 'main.asm',
      files: ['colours.asm'],
      library: ['names.asm'],
    });
    expect(lesson.exercises.make!.solutionFiles).toEqual({ 'fill.asm': 'fill-solution.asm' });
  });

  it('shows the learner their files, then the library, read-only', () => {
    const lp = lessonProgress(emptyProgress(), lesson);
    expect(exerciseFiles(lesson, lp, 'run').map((f) => [f.name, f.readOnly])).toEqual([
      ['main.asm', false],
      ['colours.asm', false],
      ['names.asm', true],
    ]);
  });

  it.each(['run', 'make'] as const)('the %s solution passes every check', (step) => {
    const report = checkSolution(runner, lesson, step);
    expect(report.results.filter((r) => r.status !== 'pass')).toEqual([]);
  });

  it('the make starter fails, and passes with the subroutine written in the second file', () => {
    expect(checkExercise(runner, lesson, 'make').passed).toBe(false);
    const p = updateLesson(
      emptyProgress(),
      lesson,
      setFiles(lesson, 'make', {
        ...filesFor(lesson, lessonProgress(emptyProgress(), lesson), 'make'),
        'fill.asm': FILL,
      }),
    );
    const files = filesFor(lesson, lessonProgress(p, lesson), 'make');
    expect(Object.keys(files)).toEqual(['rows.asm', 'fill.asm']);
    const res = runCheckRequest(runner, [lesson], {
      lesson: '2.90',
      step: 'make',
      code: files,
      measure: false,
    });
    expect(res.passed).toBe(true);
  });

  it('places the subroutine of the second file in its listing, under its own name', () => {
    const r = assembleExercise(
      lesson,
      'run',
      filesFor(lesson, lessonProgress(emptyProgress(), lesson), 'run'),
    );
    expect(r.ok).toBe(true);
    const paint = r.labels.paint!;
    expect(r.addressToLine.get(paint)).toEqual({ file: 'colours.asm', line: 2 });
  });

  it('a deleted starter file is gone, a file the learner adds can be included', () => {
    const missing = assembleExercise(lesson, 'run', { 'main.asm': lesson.files['main.asm']! });
    expect(missing.ok).toBe(false);
    expect(missing.diagnostics).toContainEqual(
      expect.objectContaining({ file: 'main.asm', line: 8 }),
    );
    const renamed = assembleExercise(lesson, 'run', {
      'main.asm': lesson.files['main.asm']!.replace('"colours.asm"', '"paint.asm"'),
      'paint.asm': lesson.files['colours.asm']!,
    });
    expect(renamed.ok).toBe(true);
    expect(renamed.addressToLine.get(renamed.labels.paint!)?.file).toBe('paint.asm');
  });

  it('a library file cannot be replaced by the learner', () => {
    const r = assembleExercise(lesson, 'run', {
      ...filesFor(lesson, lessonProgress(emptyProgress(), lesson), 'run'),
      'names.asm': 'BORDER = $d021\nSCREEN = $0400\n',
    });
    expect(r.ok).toBe(true);
    expect(
      checkExercise(runner, lesson, 'run', {
        'main.asm': lesson.files['main.asm']!,
        'colours.asm': lesson.files['colours.asm']!,
        'names.asm': 'BORDER = $d021\n',
      }).passed,
    ).toBe(true);
  });
});

describe('uses and avoids over every file of the learner (T-100)', () => {
  const make = lesson.exercises.make!;
  const variant = (kind: 'uses' | 'avoids', instruction: Mnemonic): Lesson => ({
    ...lesson,
    exercises: {
      ...lesson.exercises,
      make: {
        ...make,
        checks: [make.checks[0]!, { id: 'k', title: 'k', kind, instruction }],
      },
    },
  });
  const code = { 'rows.asm': lesson.files['rows.asm']!, 'fill.asm': FILL };
  const result = (l: Lesson) => checkExercise(runner, l, 'make', code).results[1]!;

  it('an instruction only in fill.asm satisfies uses', () => {
    expect(result(variant('uses', 'inx'))).toMatchObject({
      status: 'pass',
      detail: 'fill.asm line 4: inx',
    });
    expect(result(variant('uses', 'dex'))).toMatchObject({
      status: 'fail',
      detail: 'your program never uses dex',
    });
  });

  it('an instruction only in fill.asm fails avoids, with the file named', () => {
    expect(result(variant('avoids', 'inx'))).toMatchObject({
      status: 'fail',
      detail: 'fill.asm line 4 uses inx',
    });
    expect(result(variant('avoids', 'jsr'))).toMatchObject({
      status: 'fail',
      detail: 'rows.asm line 5 uses jsr',
    });
    expect(result(variant('avoids', 'rts'))).toMatchObject({
      status: 'fail',
      detail: 'rows.asm line 6 and fill.asm line 7 use rts',
    });
  });

  it("judges the reference solution's files under the learner's names", () => {
    expect(checkSolution(runner, variant('uses', 'inx'), 'make').results[1]).toMatchObject({
      status: 'pass',
      detail: 'fill.asm line 5: inx',
    });
  });
});

describe('lesson format: several files', () => {
  const base = (exercise: string) => ({
    'lesson.md': `---\ntitle: T\nexercises:\n  run:\n    starter: a.asm\n${exercise}    checks: [{ id: x, title: X, kind: assembles }]\n---\n\n## Run\n\nGo.\n`,
    'a.asm': '* = $0810\n rts\n',
    'b.asm': '; b\n',
    'c.asm': '; c\n',
  });
  const problems = (files: Record<string, string>) => {
    try {
      parseLesson('content/module-1/1.1-t', files);
      return [];
    } catch (e) {
      return (e as { issues: string[] }).issues;
    }
  };

  it('rejects missing, repeated and clashing files', () => {
    expect(
      problems(base('    files: [b.asm, nope.asm, b.asm]\n    library: [c.asm, a.asm]\n')),
    ).toEqual([
      expect.stringMatching(/^exercises\.run\.files\[1\]: no file "nope\.asm"/),
      'exercises.run.files[2]: "b.asm" is listed twice',
      "exercises.run.library[1]: is already one of the learner's files",
    ]);
  });

  it('accepts a valid set, and a run exercise has no solutionFiles', () => {
    expect(problems(base('    files: [b.asm]\n    library: [c.asm]\n'))).toEqual([]);
    expect(problems(base('    solutionFiles: { b.asm: c.asm }\n'))[0]).toMatch(
      /solutionFiles: unknown key/,
    );
  });
});
