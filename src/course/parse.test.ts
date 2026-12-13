import { describe, expect, it } from 'vitest';
import type { CheckResult } from '../checks';
import type { Diagnostic } from '../assembler';
import { lessonDirectories, parseCourse } from './content';
import { hintsFor } from './exercise';
import { LessonError, parseLesson } from './parse';

const DIR = 'content/module-2/2.9-test-lesson';
const ASM = '* = $0810\n rts\n';

const FRONT = `title: Test lesson
predictions:
  - id: x
    question: X?
    answer: $00
    measure: { kind: register, register: x }
exercises:
  run:
    starter: a.asm
    checks:
      - { id: back, title: Returns, kind: returns, frames: 1 }
  make:
    starter: a.asm
    solution: b.asm
    checks:
      - { id: border, title: Border, kind: memory, range: $d020, equals: 2 }
    hints:
      - Plain hint
      - { check: border, text: Border hint }
      - { diagnostic: undefined-symbol, text: Label hint }`;

const BODY = `
## Learn

Text.

## Predict

Guess.

## Run

Run it.

## Make

Make it.
`;

function lesson(front = FRONT, body = BODY, files: Record<string, string> = {}) {
  return parseLesson(DIR, {
    'lesson.md': `---\n${front}\n---\n${body}`,
    'a.asm': ASM,
    'b.asm': ASM,
    ...files,
  });
}

/** The problems parseLesson reports. */
function problems(
  front = FRONT,
  body = BODY,
  files: Record<string, string> = {},
  dir = DIR,
): string[] {
  try {
    parseLesson(dir, {
      'lesson.md': `---\n${front}\n---\n${body}`,
      'a.asm': ASM,
      'b.asm': ASM,
      ...files,
    });
  } catch (e) {
    if (e instanceof LessonError) return e.issues;
    throw e;
  }
  return [];
}

describe('parseLesson', () => {
  it('parses a valid lesson', () => {
    const l = lesson();
    expect(l).toMatchObject({
      id: '2.9',
      module: 2,
      number: 9,
      slug: '2.9-test-lesson',
      title: 'Test lesson',
    });
    expect(l.sections.map((s) => s.step)).toEqual(['learn', 'predict', 'run', 'make']);
    expect(l.sections[0]!.markdown).toBe('Text.');
    expect(l.exercises.run).toMatchObject({ starter: 'a.asm', solution: 'a.asm' });
    expect(l.exercises.run!.run).toEqual({ entry: 0x0810, frames: 50, stop: 'return' });
    // The assembles check is added in front.
    expect(l.exercises.run!.checks.map((c) => c.id)).toEqual(['assembles', 'back']);
    expect(l.exercises.make!.hints).toEqual([
      { text: 'Plain hint' },
      { check: 'border', text: 'Border hint' },
      { diagnostic: 'undefined-symbol', text: 'Label hint' },
    ]);
    expect(l.predictions[0]).toMatchObject({ answer: 0, format: 'hex' });
    expect(Object.keys(l.files).sort()).toEqual(['a.asm', 'b.asm']);
  });

  it('suggests the key that was probably meant', () => {
    expect(
      problems(FRONT.replace('    checks:\n      - { id: back', '    chekcs:\n      - { id: back')),
    ).toEqual([
      'exercises.run.chekcs: unknown key (did you mean "checks"?); allowed: starter, checks, hints, entry, frames, stop, runs, files, library, keys',
      'exercises.run.checks: missing',
    ]);
  });

  it('rejects unknown check kinds and keys with a path', () => {
    expect(problems(FRONT.replace('kind: memory, range', 'kind: memroy, range'))).toEqual([
      'exercises.make.checks[0].kind: expected one of assembles, memory, unchanged, register, flag, returns, cycles, uses, avoids, within, text, count, ink, change, sprite, sprite-moves, picture, sid, got string "memroy" (did you mean "memory"?)',
      'exercises.make.hints[1].check: expected one of assembles, got string "border"',
    ]);
    expect(problems(FRONT.replace('range: $d020', 'rnage: $d020'))).toContain(
      'exercises.make.checks[0].rnage: unknown key (did you mean "range"?); allowed: kind, range, equals, mask, id, title, after, every, by',
    );
  });

  it('rejects text that YAML cuts short or quotes literally (T-090)', () => {
    // An unquoted " #" starts a comment: the question would read "X holds `$3A`. After `cpx".
    const cut = 'review:\n  - id: cpx\n    question: X holds `$3A`. After `cpx #$3a`, is C set?\n';
    expect(problems(`${FRONT}\n${cut}    answer: yes`)).toEqual([
      'front matter line 24: " #" in an unquoted value starts a YAML comment and cuts the text short at "X holds `$3A`. After `cpx"; put the value in single quotes',
    ]);
    // Quoted, it is fine.
    const quoted = cut.replace(/question: (.*)\n/, "question: '$1'\n");
    expect(problems(`${FRONT}\n${quoted}    answer: yes`)).toEqual([]);
    // In a block value the quotes are text.
    const block = FRONT.replace(
      '- Plain hint',
      "- >-\n        A hint that goes on\n        'with `cpx #$3a` in quotes.'",
    );
    expect(problems(block)).toEqual([
      'front matter line 21: a quote at the start of a line in a block value (>-, |) is shown as part of the text; quotes are only needed in a one-line value',
    ]);
    // An odd number of backticks.
    expect(problems(FRONT.replace('Plain hint', 'Plain `hint'))).toEqual([
      'front matter line 19: odd number of backticks in "Plain `hint": text cut short?',
    ]);
  });

  it('validates values', () => {
    expect(problems(FRONT.replace('equals: 2 }', 'equals: 300 }'))).toContain(
      'exercises.make.checks[0].equals: 300 is out of range (0 to 255)',
    );
    expect(problems(FRONT.replace('range: $d020', 'range: $d0g0'))[0]).toMatch(
      /^exercises\.make\.checks\[0\]\.range: expected an address/,
    );
    expect(problems(FRONT.replace('frames: 1 }', 'frames: 1 }\n    frames: 0'))).toContain(
      'exercises.run.frames: 0 is out of range (1 to 500)',
    );
    expect(problems(FRONT.replace('register: x }', 'register: q }'))).toContain(
      'predictions[0].measure.register: expected one of a, x, y, sp, got string "q"',
    );
  });

  it('checks that check frames fit the run', () => {
    expect(problems(FRONT.replace('frames: 1 }', 'frames: 60 }'))).toContain(
      'exercises.run.checks[0].frames: 60 is longer than the exercise lets the program run (frames: 50)',
    );
  });

  it('rejects duplicate check ids and a hint keyed to a missing check', () => {
    const dup = FRONT.replace(
      '      - { id: border, title: Border, kind: memory, range: $d020, equals: 2 }',
      '      - { id: border, title: Border, kind: memory, range: $d020, equals: 2 }\n      - { id: border, title: Again, kind: memory, range: $d021, equals: 2 }',
    );
    expect(problems(dup)).toEqual([
      'exercises.make.checks[1].id: "border" is used by another check',
    ]);
    expect(problems(FRONT.replace('check: border', 'check: boarder'))).toEqual([
      'exercises.make.hints[1].check: expected one of assembles, border, got string "boarder" (did you mean "border"?)',
    ]);
    expect(
      problems(FRONT.replace('diagnostic: undefined-symbol', 'diagnostic: undefined-label'))[0],
    ).toMatch(
      /^exercises\.make\.hints\[2\]\.diagnostic: expected one of .*got string "undefined-label"/,
    );
  });

  it('rejects missing and unexpected files', () => {
    expect(problems(FRONT.replace('solution: b.asm', 'solution: c.asm'))).toEqual([
      'exercises.make.solution: no file "c.asm" in the lesson directory (did you mean "a.asm"?); .asm files there: a.asm, b.asm',
    ]);
    expect(problems(FRONT, BODY, { 'notes.txt': 'x' })).toEqual([
      'notes.txt: unexpected file in a lesson directory (only lesson.md and .asm files)',
    ]);
    expect(problems(FRONT.replace('solution: b.asm', 'solution: a.asm'))).toEqual([
      'exercises.make.solution: must be a different file from the starter',
    ]);
  });

  it('requires step sections to be known, ordered and to match the exercises', () => {
    expect(problems(FRONT, BODY.replace('## Make', '## Mkae'))).toEqual([
      'line 36: "## Mkae" is not a step heading; use one of "## Recall", "## Learn", "## Predict", "## Run", "## Modify", "## Make" (did you mean "Make"?) (use ### or deeper for headings inside a step)',
      'exercises.make: has no "## Make" section in the text',
    ]);
    expect(problems(FRONT, BODY.replace('## Learn', '## Make'))).toContain(
      'line 28: "## Predict" is out of order or repeated; steps go Recall, Learn, Predict, Run, Modify, Make',
    );
    expect(problems(FRONT, 'Intro\n' + BODY)).toEqual([
      'line 23: text before the first step heading (e.g. "## Learn")',
    ]);
    expect(problems(FRONT, BODY + '\n## Modify\n\nMore.\n')).toContain(
      'line 40: "## Modify" is out of order or repeated; steps go Recall, Learn, Predict, Run, Modify, Make',
    );
    expect(problems(FRONT.replace(/predictions:[\s\S]*?exercises:/, 'exercises:'))).toEqual([
      '## Predict: section has no predictions (predictions in the front matter)',
    ]);
  });

  it('allows headings inside code fences and ### headings inside a step', () => {
    const l = lesson(
      FRONT,
      BODY.replace('Text.', 'Text.\n\n### Detail\n\n```\n## not a heading\n```'),
    );
    expect(l.sections[0]!.markdown).toContain('## not a heading');
  });

  it('reports YAML errors with their line', () => {
    expect(problems('title: A\ntitle: B\nexercises: {}')[0]).toMatch(
      /^front matter line 3: Map keys must be unique/,
    );
  });

  it('checks the directory names', () => {
    expect(problems(FRONT, BODY, {}, 'content/module-3/2.9-test-lesson')).toEqual([
      'directory: lesson 2.9 is in module-3',
    ]);
    expect(problems(FRONT, BODY, {}, 'content/module-2/2.9 Test')[0]).toMatch(
      /^directory: "2.9 Test" should look like/,
    );
  });

  it('needs front matter', () => {
    expect(() => parseLesson(DIR, { 'lesson.md': '## Learn\n\nx' })).toThrow(
      /must start with a line "---"/,
    );
  });
});

describe('parseCourse', () => {
  it('groups files by lesson directory and sorts lessons', () => {
    const md = `---\n${FRONT}\n---\n${BODY}`;
    const raw = {
      '../../content/README.md': '# Content',
      '../../content/module-2/2.10-later/lesson.md': md,
      '../../content/module-2/2.10-later/a.asm': ASM,
      '../../content/module-2/2.10-later/b.asm': ASM,
      '../../content/module-2/2.9-test-lesson/lesson.md': md,
      '../../content/module-2/2.9-test-lesson/a.asm': ASM,
      '../../content/module-2/2.9-test-lesson/b.asm': ASM,
    };
    expect([...lessonDirectories(raw).keys()].sort()).toEqual([
      'content/module-2/2.10-later',
      'content/module-2/2.9-test-lesson',
    ]);
    expect(parseCourse(raw).map((l) => l.id)).toEqual(['2.9', '2.10']);
  });

  it('reports every broken lesson at once', () => {
    const raw = {
      'content/module-2/2.1-a/lesson.md': 'nope',
      'content/module-2/2.2-b/lesson.md': '---\ntitle: x\n',
    };
    expect(() => parseCourse(raw)).toThrow(/2\.1-a[\s\S]*2\.2-b/);
  });
});

describe('hintsFor', () => {
  const make = lesson().exercises.make!;
  const result = (id: string, status: CheckResult['status']): CheckResult => ({
    id,
    title: id,
    kind: 'memory',
    status,
    expected: '',
    detail: '',
  });
  const diag = (code: Diagnostic['code']): Diagnostic => ({
    severity: 'error',
    code,
    message: '',
    file: 'a.asm',
    line: 1,
    column: 1,
    endColumn: 2,
  });

  it('offers only general hints when nothing specific applies', () => {
    expect(hintsFor(make).map((h) => h.text)).toEqual(['Plain hint']);
    expect(hintsFor(make, [result('border', 'pass')]).map((h) => h.text)).toEqual(['Plain hint']);
  });

  it('puts hints for a failing check or a reported diagnostic first', () => {
    expect(hintsFor(make, [result('border', 'fail')]).map((h) => h.text)).toEqual([
      'Border hint',
      'Plain hint',
    ]);
    expect(hintsFor(make, [], [diag('undefined-symbol')]).map((h) => h.text)).toEqual([
      'Label hint',
      'Plain hint',
    ]);
  });
});
