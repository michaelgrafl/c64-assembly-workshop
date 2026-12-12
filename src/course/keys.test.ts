// T-066: the exercise key `keys`.
import { describe, expect, it } from 'vitest';
import { exerciseKeys, readsSpaceKey } from './keys';
import { LessonError, parseLesson } from './parse';

const ASM = '* = $0810\n rts\n';
const BODY = '\n## Run\n\nRun it.\n\n## Make\n\nMake it.\n';

function parse(run: string, make = '') {
  const front =
    'title: Keys\nexercises:\n  run:\n    starter: a.asm\n' +
    '    checks:\n      - { id: back, title: Returns, kind: returns, frames: 1 }\n' +
    run +
    '  make:\n    starter: a.asm\n    solution: b.asm\n' +
    '    checks:\n      - { id: back, title: Returns, kind: returns, frames: 1 }\n' +
    make;
  return parseLesson('content/module-5/5.9-keys', {
    'lesson.md': `---\n${front}---\n${BODY}`,
    'a.asm': ASM,
    'b.asm': ASM,
  });
}

function problems(run: string): string[] {
  try {
    parse(run);
  } catch (e) {
    if (e instanceof LessonError) return e.issues;
    throw e;
  }
  return [];
}

describe('exercise key keys (T-066)', () => {
  it('is optional: without it the exercise opens with the C64 keyboard', () => {
    const l = parse('');
    expect(l.exercises.run!.keys).toBeUndefined();
    expect(exerciseKeys(l.exercises.run!)).toBe('keyboard');
    expect(exerciseKeys(null)).toBe('keyboard');
  });

  it('is set per exercise', () => {
    const l = parse('    keys: joystick\n', '    keys: two-joysticks\n');
    expect(exerciseKeys(l.exercises.run!)).toBe('joystick');
    expect(exerciseKeys(l.exercises.make!)).toBe('two-joysticks');
  });

  it('rejects other values with a suggestion', () => {
    expect(problems('    keys: joystik\n')).toEqual([
      'exercises.run.keys: expected one of keyboard, joystick, two-joysticks, got string "joystik" (did you mean "joystick"?)',
    ]);
  });
});

describe('readsSpaceKey (T-066)', () => {
  const runs = (keys: string) =>
    '    runs:\n      - id: r\n        title: R\n        input:\n' +
    `          - { frames: 1-, ${keys} }\n` +
    '        checks:\n          - { id: c, title: C, kind: returns, frames: 2 }\n';

  it('is true when a scripted run holds SPACE', () => {
    expect(readsSpaceKey(parse(runs('keys: SPACE')).exercises.run!)).toBe(true);
    expect(readsSpaceKey(parse(runs('keys: [A, SPACE]')).exercises.run!)).toBe(true);
    expect(readsSpaceKey(parse(runs('keys: space')).exercises.run!)).toBe(true);
  });

  it('is false for joystick fire and other keys', () => {
    expect(readsSpaceKey(parse(runs('joy2: fire')).exercises.run!)).toBe(false);
    expect(readsSpaceKey(parse(runs('keys: A')).exercises.run!)).toBe(false);
    expect(readsSpaceKey(parse('').exercises.run!)).toBe(false);
    expect(readsSpaceKey(null)).toBe(false);
  });
});
