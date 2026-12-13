// The content harness (ADR-0003): every lesson in content/ is parsed strictly, every reference
// solution is assembled and run on the real emulator and must pass all of its exercise's checks,
// starters of Modify and Make exercises must fail, and every prediction's answer must match the
// machine.
import { beforeAll, describe, expect, it } from 'vitest';
import type { CheckReport, ProgramRunner } from '../checks';
import { nodeRunner } from '../checks/runner-node';
import { loadCourse } from './content';
import { checkExercise, checkSolution, measurePredictions } from './exercise';
import { EXERCISE_STEPS } from './lesson';
import { projectHarness } from './project';
import { answerText, checkAnswer } from './questions';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const lessons = loadCourse();

function summary(report: CheckReport): string {
  const diagnostics = report.program.diagnostics.map(
    (d) => `  ${d.file}:${d.line}: ${d.severity}: ${d.message}`,
  );
  const results = report.results.map((r) => `  ${r.status.padEnd(7)} ${r.id}: ${r.detail}`);
  return [...diagnostics, ...results].join('\n');
}

describe('content', () => {
  it('has lessons', () => {
    expect(lessons.length).toBeGreaterThan(0);
  });

  describe.each(lessons.map((l) => [`${l.id} ${l.title}`, l] as const))('%s', (_, lesson) => {
    if (lesson.project) {
      // T-073 (ADR-0021): the harness rules for projects, milestone by milestone.
      it('project: every milestone solution passes its own and earlier tests; the one before fails', () => {
        expect(projectHarness(runner, lesson)).toEqual([]);
        // Pong (T-084): seven milestones, each reference run against every earlier one's tests,
        // take about 30 s on a quiet machine.
      }, 180_000);
    }
    for (const step of EXERCISE_STEPS) {
      const e = lesson.exercises[step];
      if (!e || lesson.project) continue;

      it(`${step}: the reference solution assembles cleanly and passes every check`, () => {
        const report = checkSolution(runner, lesson, step);
        expect(report.program.diagnostics, `${e.solution} must assemble without warnings`).toEqual(
          [],
        );
        expect(report.passed, `${lesson.dir}/${e.solution}:\n${summary(report)}`).toBe(true);
      });

      if (step !== 'run') {
        it(`${step}: the unmodified starter fails`, () => {
          const report = checkExercise(runner, lesson, step);
          const failed = report.results.filter((r) => r.status === 'fail');
          expect(
            failed.length,
            `${lesson.dir}/${e.starter} passes every ${step} check:\n${summary(report)}`,
          ).toBeGreaterThan(0);
        });
      }
    }

    it('questions: has a review bank, and every shown answer counts as right', () => {
      // Review questions are optional in a project (ADR-0021).
      expect(lesson.review.length, `${lesson.dir} needs review questions`).toBeGreaterThanOrEqual(
        lesson.project ? 0 : 3,
      );
      const questions = [...Object.values(lesson.quiz).flat(), ...lesson.review];
      for (const q of questions) {
        expect(checkAnswer(q, answerText(q)), `question ${q.id}`).toBe(true);
      }
    });

    if (lesson.predictions.length) {
      it('predictions: every answer matches the machine', () => {
        const measured = measurePredictions(runner, lesson);
        for (const p of lesson.predictions) {
          const m = measured.find((x) => x.id === p.id)!;
          expect(m.problem, `prediction ${p.id}`).toBeUndefined();
          expect(m.actual, `prediction ${p.id}: "${p.question}"`).toBe(p.answer);
        }
      });
    }
  });
});
