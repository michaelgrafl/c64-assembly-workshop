// The T-070 fixture lesson: a frame loop that moves a ball with joystick 2, checked by scripted
// runs. Its reference solutions pass, its starter fails, and a broken program fails with a message
// that names the run and the frame.
import { beforeAll, describe, expect, it } from 'vitest';
import type { ProgramRunner } from '../../checks';
import { nodeRunner } from '../../checks/runner-node';
import { loadCourse } from '../content';
import { checkExercise, checkSolution, hintsFor } from '../exercise';
import { runCheckRequest } from '../check-service';
import { loadFixtures } from '.';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const lesson = loadFixtures().find((l) => l.id === '5.90')!;

describe('fixture lesson 5.90 (scripted runs)', () => {
  it('is not part of the course', () => {
    expect(lesson).toBeDefined();
    expect(loadCourse().some((l) => l.id === lesson.id)).toBe(false);
  });

  it('parses its runs, inputs and timed checks', () => {
    const run = lesson.exercises.run!;
    expect(run.checks.map((c) => c.id)).toEqual(['assembles', 'ball-drawn']);
    expect(run.runs!.map((r) => r.id)).toEqual(['left', 'right', 'wall', 'still']);
    expect(run.runs![0]!.input).toEqual([{ from: 5, to: 14, joy1: 0, joy2: 4, keys: [] }]);
    expect(run.runs![2]!.input).toEqual([{ from: 1, to: 40, joy1: 0, joy2: 4, keys: [] }]);
    expect(run.runs![0]!.checks[0]).toMatchObject({
      kind: 'change',
      address: 0xfb,
      amount: -1,
      when: { at: 'every', from: 6, to: 14 },
    });
    expect(lesson.exercises.make!.hints[0]!.check).toBe('make-right');
  });

  it.each(['run', 'make'] as const)('the %s solution passes every check', (step) => {
    const report = checkSolution(runner, lesson, step);
    expect(report.results.filter((r) => r.status !== 'pass')).toEqual([]);
    expect(report.runs!.every((r) => r.record?.outcome === 'finished')).toBe(true);
  });

  it('the make starter fails the right-hand runs, and the hint for it applies', () => {
    const report = checkExercise(runner, lesson, 'make');
    const failing = report.results.filter((r) => r.status === 'fail');
    expect(failing.map((r) => [r.run, r.id])).toEqual([
      ['With the joystick held right for 10 frames', 'make-right'],
      ['With the joystick held right for 30 frames', 'make-wall'],
    ]);
    expect(failing[0]!.detail).toBe(
      'at the end of frame 6: $00FB went from $14 to $14, expected $15',
    );
    expect(hintsFor(lesson.exercises.make!, report.results)[0]!.check).toBe('make-right');
    // the report shows the end of the first failing run
    expect(report.run).toBe(report.runs![0]!.record);
  });

  it('a ball that moves 2 columns per frame fails, naming the run and the frame', () => {
    const code = lesson.files['mover.asm']!.replace('        dex\n', '        dex\n        dex\n');
    const res = runCheckRequest(runner, [lesson], {
      lesson: '5.90',
      step: 'run',
      code,
      measure: false,
    });
    expect(res.passed).toBe(false);
    const left = res.results.find((r) => r.id === 'left-steps')!;
    expect(left.status).toBe('fail');
    expect(left.run).toBe('With the joystick held left for 10 frames');
    expect(left.detail).toBe(
      // the ball moved in frame 5 already (input from frame 5); checks start at frame 6
      'at the end of frame 6: $00FB went from $12 to $10, expected $11',
    );
    expect(res.results.find((r) => r.id === 'right-steps')!.status).toBe('pass');
    expect(res.outcome).toBe('finished');
  });
});
