// T-073 (ADR-0021): "Assemble & run" in a project. The current milestone's tests run first, then
// the following milestones' while they pass, then the earlier ones' so a regression shows; one
// check request per milestone, so the course pane shows each milestone's results as they arrive.
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import {
  currentMilestone,
  lessonProgress,
  nextMilestoneToTest,
  recordMilestoneRun,
  updateLesson,
  type CheckResponse,
  type Lesson,
} from '../../course';
import type { CheckState } from '../panes/CoursePane';
import type { Checker } from './checker';
import { progressStore } from './progressStore';

const sameBytes = (a: Uint8Array | null, b: Uint8Array | null) =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((x, i) => x === b[i]));

export interface ProjectRunArgs {
  checker: Checker;
  lesson: Lesson;
  /** The learner's editable files, entry first. */
  source: Record<string, string>;
  /** The program launched on the visible machine, to compare with the one checked. */
  launched: Uint8Array | null;
  /** This run's number; a newer run (a higher `checkSeq.current`) stops this one. */
  seq: number;
  checkSeq: MutableRefObject<number>;
  setCheck: Dispatch<SetStateAction<CheckState>>;
  setRunNote: Dispatch<SetStateAction<string | null>>;
}

/** Test the learner's files milestone by milestone, recording each milestone's run in progress. */
export function runProjectTests(a: ProjectRunArgs): void {
  const { lesson, seq } = a;
  const ms = lesson.project?.milestones ?? [];
  const current = currentMilestone(lesson, lessonProgress(progressStore.get(), lesson));
  const tested = new Map<string, boolean>();
  const responses: Record<string, CheckResponse> = {};
  const stale = () => seq !== a.checkSeq.current;
  let first = true;

  const next = () => {
    const i = nextMilestoneToTest(lesson, current, tested);
    if (i === null) {
      a.setCheck((s) => ({ ...s, checking: false, project: { responses, testing: null } }));
      return;
    }
    const m = ms[i]!;
    a.setCheck((s) => ({
      ...s,
      checking: true,
      project: { responses: { ...responses }, testing: m.id },
    }));
    a.checker
      .check({ lesson: lesson.id, step: 'make', milestone: m.id, code: a.source, measure: false })
      .then((response) => {
        if (stale()) return;
        responses[m.id] = response;
        tested.set(m.id, response.passed);
        progressStore.update((p) =>
          updateLesson(
            p,
            lesson,
            recordMilestoneRun(
              lesson,
              m.id,
              {
                passed: response.passed,
                results: response.results,
                diagnostics: response.diagnostics.map((d) => d.code),
              },
              first,
            ),
          ),
        );
        if (first) {
          const passing = response.results.filter((r) => r.status === 'pass').length;
          a.setRunNote(
            (n) =>
              (n ? n + ' · ' : '') +
              `milestone ${i + 1}: ${passing} / ${response.results.length} tests passing`,
          );
          if (a.launched && !sameBytes(a.launched, response.prg)) {
            a.setRunNote('the checked program differs from the one that ran (please report this)');
          }
        }
        first = false;
        a.setCheck((s) => ({ ...s, response }));
        next();
      })
      .catch((e: Error) => {
        if (stale()) return;
        a.setCheck({
          checking: false,
          response: null,
          error: e.message,
          project: { responses, testing: null },
        });
      });
  };
  next();
}
