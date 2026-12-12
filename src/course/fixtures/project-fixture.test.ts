// The T-073 fixture project (ADR-0021): a brief and three milestones over one set of files, each
// with a complete reference solution. The content harness rules for projects run on it, and on
// broken copies of it to show that each rule catches what it should.
import { beforeAll, describe, expect, it } from 'vitest';
import type { ProgramRunner } from '../../checks';
import { nodeRunner } from '../../checks/runner-node';
import { aiChatExport, exerciseExportInput } from '../ai-export';
import { runCheckRequest } from '../check-service';
import { loadCourse } from '../content';
import { exerciseKeys, projectReadsSpaceKey } from '../keys';
import type { Lesson } from '../lesson';
import { parseLesson } from '../parse';
import {
  emptyProgress,
  filesFor,
  lessonComplete,
  lessonProgress,
  parseProgress,
  setFiles,
  updateLesson,
} from '../progress';
import {
  checkMilestone,
  currentMilestone,
  milestoneSolutionFiles,
  nextMilestoneToTest,
  projectHarness,
  recordMilestoneRun,
} from '../project';
import { loadFixtures } from '.';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const lesson = loadFixtures().find((l) => l.id === '5.91')!;
const ms = lesson.project!.milestones;

describe('fixture project 5.91', () => {
  it('is a project, not part of the course', () => {
    expect(loadCourse().some((l) => l.id === lesson.id)).toBe(false);
    expect(lesson.project!.export).toBe('paddle.prg');
    expect(ms.map((m) => [m.id, m.frames])).toEqual([
      ['frame-loop', 20],
      ['draw', 20],
      ['move', 70],
    ]);
    // the project's file set is a Make exercise, its brief the one section
    expect(lesson.exercises.make).toMatchObject({
      starter: 'main.asm',
      files: ['paddle.asm'],
      library: ['names.asm'],
      keys: 'joystick', // T-116
    });
    expect(lesson.sections.map((s) => s.step)).toEqual(['make']);
    expect(lesson.sections[0]!.markdown).toMatch(/^Build a paddle/);
    expect(ms[2]!.solution).toEqual({
      'main.asm': 'move/main.asm',
      'paddle.asm': 'move/paddle.asm',
    });
    expect(ms[0]!.solution).toEqual({ 'main.asm': 'frame-loop/main.asm' });
  });

  it('passes the content harness rules for projects', () => {
    expect(projectHarness(runner, lesson)).toEqual([]);
  });

  it('checks a milestone on the learner files, through the check service', () => {
    const solution = milestoneSolutionFiles(lesson, ms[1]!);
    const res = runCheckRequest(runner, [lesson], {
      lesson: '5.91',
      step: 'make',
      milestone: 'draw',
      code: { ...solution },
      measure: false,
    });
    expect(res.milestone).toBe('draw');
    expect(res.passed).toBe(true);
    expect(res.results.map((r) => r.id)).toEqual(['assembles', 'pos', 'drawn']);
    expect(checkMilestone(runner, lesson, 'move', solution).passed).toBe(false);
  });
});

describe('Copy for AI chat in a project', () => {
  it('sends the brief, the milestone and its results, never a reference solution', () => {
    const code = { 'main.asm': lesson.files['frame-loop/main.asm']!, 'paddle.asm': '; mine\n' };
    const response = runCheckRequest(runner, [lesson], {
      lesson: '5.91',
      step: 'make',
      milestone: 'draw',
      code,
      measure: false,
    });
    const text = aiChatExport(
      exerciseExportInput({
        mode: 'hints',
        lesson,
        step: 'make',
        milestone: 'draw',
        code,
        ep: { attempts: 1, passed: false, hints: [0], solutionSeen: false },
        response,
      }),
    );
    expect(text).toContain(
      '## Lesson 5.91: A paddle project (test fixture) (a project, milestone 2 of 3)',
    );
    expect(text).toContain('Build a paddle at the bottom of the screen');
    expect(text).toContain('### Milestone 2 of 3: Draw the paddle');
    expect(text).toContain('The paddle starts at column 18');
    expect(text).toContain('Write a subroutine `draw`'); // the revealed hint
    expect(text).toContain('`names.asm` (provided by the course, read-only)');
    expect(text).not.toContain('sta ROW+1,x'); // the reference solution of draw
  });
});

describe('the harness rules catch broken projects', () => {
  const variant = (change: (files: Record<string, string>) => void): Lesson => {
    const files: Record<string, string> = { ...lesson.files };
    change(files);
    return parseLesson('src/course/fixtures/module-5/5.91-project-fixture', {
      ...files,
      'lesson.md': LESSON_MD,
    });
  };

  it('a solution that fails an earlier milestone', () => {
    const broken = variant((f) => {
      f['move/main.asm'] = f['move/main.asm']!.replace('lda #2          ; red', 'lda #5');
    });
    expect(projectHarness(runner, broken)).toEqual([
      expect.stringMatching(
        /^the reference solution of milestone 3 \(move\) fails the tests of milestone 1 \(frame-loop\): The border is red/,
      ),
    ]);
  });

  it('a milestone the previous solution already passes, and a starter that passes', () => {
    const broken = variant((f) => {
      f['main.asm'] = f['frame-loop/main.asm']!;
      f['frame-loop/main.asm'] = f['draw/main.asm']!;
      f['frame-loop/paddle.asm'] = f['draw/paddle.asm']!;
    });
    expect(projectHarness(runner, broken)).toEqual([
      'the starter files already pass every test of milestone 1 (frame-loop)',
      'the reference solution of milestone 1 (frame-loop) already passes every test of milestone 2 (draw)',
    ]);
  });

  it('a solution with an assembler warning', () => {
    const broken = variant((f) => {
      f['draw/paddle.asm'] = f['draw/paddle.asm']!.replace('lda #$a0', 'lda 160');
    });
    expect(projectHarness(runner, broken)[0]).toMatch(
      /^the reference solution of milestone 2 \(draw\) does not assemble cleanly: draw\/paddle\.asm line 3: /,
    );
  });
});

describe('a learner working through the project', () => {
  it('the current milestone is the first not passed; the project completes with the last', () => {
    let p = emptyProgress();
    const lp = () => lessonProgress(p, lesson);
    expect(currentMilestone(lesson, lp())).toBe(0);
    const pass = (id: string, passed: boolean, attempt = true) => {
      p = updateLesson(
        p,
        lesson,
        recordMilestoneRun(lesson, id, { passed, results: [], diagnostics: [] }, attempt),
      );
    };
    pass('frame-loop', true);
    pass('draw', false, false);
    expect(currentMilestone(lesson, lp())).toBe(1);
    expect(lp().milestones!['draw']).toMatchObject({ attempts: 1, passed: false });
    // a regression does not take a pass away
    pass('frame-loop', false, false);
    expect(currentMilestone(lesson, lp())).toBe(1);
    expect(lp().exercises.make).toMatchObject({ attempts: 1, passed: false });
    pass('draw', true);
    pass('move', true, false);
    expect(lessonComplete(lesson, lp())).toBe(true);
    expect(lp().exercises.make).toMatchObject({ attempts: 2, passed: true });
    expect(lp().done).toEqual(['make']);
    // and it survives a save and a load
    const loaded = parseProgress(JSON.parse(JSON.stringify(p)));
    expect(lessonComplete(lesson, lessonProgress(loaded, lesson))).toBe(true);
  });

  it('tests the current milestone, the next ones while they pass, then the earlier ones', () => {
    const order = (current: number, outcome: Record<string, boolean>) => {
      const tested = new Map<string, boolean>();
      const out: string[] = [];
      for (;;) {
        const i = nextMilestoneToTest(lesson, current, tested);
        if (i === null) return out;
        out.push(ms[i]!.id);
        tested.set(ms[i]!.id, outcome[ms[i]!.id] ?? false);
      }
    };
    expect(order(1, { draw: false })).toEqual(['draw', 'frame-loop']);
    expect(order(1, { draw: true, move: false })).toEqual(['draw', 'move', 'frame-loop']);
    expect(order(0, { 'frame-loop': true, draw: true, move: true })).toEqual([
      'frame-loop',
      'draw',
      'move',
    ]);
    // all passed: every milestone's tests, in order
    expect(order(3, {})).toEqual(['frame-loop', 'draw', 'move']);
  });

  it('keeps one set of files for the whole project, in code.make and files.make', () => {
    const files = { ...filesFor(lesson, lessonProgress(emptyProgress(), lesson), 'make') };
    expect(Object.keys(files)).toEqual(['main.asm', 'paddle.asm']);
    const p = updateLesson(
      emptyProgress(),
      lesson,
      setFiles(lesson, 'make', { ...files, 'paddle.asm': '; mine\n' }),
    );
    expect(p.lessons['5.91']!.files).toEqual({ make: { 'paddle.asm': '; mine\n' } });
  });
});

describe('project format errors', () => {
  const problems = (md: string, files: Record<string, string> = {}) => {
    try {
      parseLesson('content/module-6/6.9-p', {
        'lesson.md': md,
        'main.asm': '* = $0810\n',
        ...files,
      });
      return [];
    } catch (e) {
      return (e as { issues: string[] }).issues;
    }
  };
  const project = (milestones: string, extra = '') =>
    `---\ntitle: P\nproject:\n  starter: main.asm\n  export: p.prg\n${extra}  milestones:\n${milestones}---\n\nThe brief.\n`;

  it('accepts a minimal project', () => {
    expect(
      problems(
        project(
          '    - { id: one, title: One, description: d, checks: [{ id: r, title: R, kind: returns, frames: 1 }] }\n',
        ),
        { 'one/main.asm': '* = $0810\n rts\n' },
      ),
    ).toEqual([]);
  });

  it('rejects a missing solution directory, a bad id, no tests, and a milestone over budget', () => {
    expect(
      problems(
        project(
          '    - { id: one, title: One, description: d, checks: [{ id: r, title: R, kind: returns, frames: 1 }] }\n' +
            '    - { id: Two, title: Two, description: d, checks: [] }\n' +
            '    - { id: three, title: Three, description: d }\n' +
            '    - { id: four, title: Four, description: d, frames: 200, runs: [{ id: a, title: A, checks: [{ id: x, title: X, kind: memory, range: 2, equals: 0 }] }, { id: b, title: B, checks: [{ id: y, title: Y, kind: memory, range: 2, equals: 0 }] }] }\n',
        ),
        { 'four/main.asm': '' },
      ),
    ).toEqual([
      'project.milestones[0]: no reference solution: put the complete program up to this milestone in the directory "one/", with its entry file one/main.asm',
      'project.milestones[1].id: use lower case letters, digits and dashes, e.g. paddle',
      'project.milestones[1].checks: needs at least one check',
      'project.milestones[2]: needs checks, runs or both: a milestone is passed by its tests',
      'project.milestones[2]: no reference solution: put the complete program up to this milestone in the directory "three/", with its entry file three/main.asm',
      'project.milestones[3]: its runs last 400 frames together, more than the 300 a milestone may take (about 5 ms each on every Assemble & run); shorten runs or drop the plain run',
    ]);
  });

  it('takes one keys for the whole project, on its file set (T-116)', () => {
    const one =
      '    - { id: one, title: One, description: d, checks: [{ id: r, title: R, kind: returns, frames: 1 }] }\n';
    const parse = (extra: string, milestones = one) =>
      parseLesson('content/module-6/6.9-p', {
        'lesson.md': project(milestones, extra),
        'main.asm': '* = $0810\n',
        'one/main.asm': '* = $0810\n rts\n',
        'two/main.asm': '* = $0810\n rts\n',
      });
    const plain = parse('');
    expect(plain.exercises.make!.keys).toBeUndefined();
    expect(exerciseKeys(plain.exercises.make!)).toBe('keyboard');
    const joy = parse('  keys: two-joysticks\n');
    expect(exerciseKeys(joy.exercises.make!)).toBe('two-joysticks');
    expect(projectReadsSpaceKey(joy.project)).toBe(false);
    expect(projectReadsSpaceKey(lesson.project)).toBe(false);
    // a milestone whose scripted run holds SPACE: the project's programs read the SPACE key
    const space = parse(
      '  keys: joystick\n',
      one +
        '    - id: two\n      title: Two\n      description: d\n      runs:\n        - id: s\n          title: S\n' +
        '          input: [{ frames: 1-, keys: SPACE }]\n          checks: [{ id: c, title: C, kind: returns, frames: 2 }]\n',
    );
    expect(projectReadsSpaceKey(space.project)).toBe(true);
    expect(
      problems(project(one, '  keys: joystik\n'), { 'one/main.asm': '* = $0810\n rts\n' }),
    ).toEqual([
      'project.keys: expected one of keyboard, joystick, two-joysticks, got string "joystik" (did you mean "joystick"?)',
    ]);
  });

  it('rejects exercises in a project and a bad export name', () => {
    expect(
      problems(
        project('    - { id: one, title: One, description: d }\n', '  export: Pong\n').replace(
          '  export: p.prg\n',
          '',
        ) + '',
        { 'one/main.asm': '' },
      ),
    ).toContain('project.export: a file name such as pong.prg: lower case, digits, dashes');
    expect(
      problems(
        '---\ntitle: P\nexercises: {}\nproject:\n  starter: main.asm\n  export: p.prg\n  milestones: [{ id: one, title: One, description: d, checks: [] }]\n---\n\nBrief\n',
        { 'one/main.asm': '' },
      ),
    ).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^exercises: a project has milestones instead/),
      ]),
    );
  });
});

const LESSON_MD = `---
title: A paddle project (test fixture)
project:
  starter: main.asm
  files: [paddle.asm]
  library: [names.asm]
  export: paddle.prg
  stop: frames
  frames: 20
  milestones:
    - id: frame-loop
      title: A frame loop
      description: d
      checks:
        - { id: red, title: The border is red, kind: memory, range: $d020, equals: 2, after: 20 }
    - id: draw
      title: Draw the paddle
      description: d
      checks:
        - { id: pos, title: The paddle starts at column 18, kind: memory, range: $fb, equals: 18, after: 2 }
        - { id: drawn, title: The paddle is drawn, kind: memory, range: $07d2-$07d4, equals: $a0, after: 2 }
    - id: move
      title: The paddle follows the joystick
      description: d
      runs:
        - id: left
          title: With the joystick held left for 10 frames
          frames: 30
          input: [{ frames: 5-14, joy2: left }]
          checks:
            - { id: left-steps, title: Left, kind: change, address: $fb, amount: -1, every: 6-14 }
---

The brief.
`;
