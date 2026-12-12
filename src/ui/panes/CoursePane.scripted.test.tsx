// @vitest-environment jsdom
// T-070: the course pane shows the checks of scripted runs, grouped under each run's title, with
// results like those of a check run of the fixture lesson's Make starter (the real run and its
// messages are tested in src/course/fixtures/fixtures.test.ts; jsdom cannot load the ROMs).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { describeCheck, type CheckResult } from '../../checks';
import {
  emptyProgress,
  lessonProgress,
  openLesson,
  recordCheckRun,
  updateLesson,
} from '../../course';
import { loadFixtures } from '../../course/fixtures';
import { progressStore } from '../course/progressStore';
import { CoursePane } from './CoursePane';

const lesson = loadFixtures().find((l) => l.id === '5.90')!;

const unsubscribe: (() => void)[] = [];
afterEach(() => {
  unsubscribe.splice(0).forEach((u) => u());
  cleanup();
});

function Pane() {
  const lp = lessonProgress(progressStore.get(), lesson);
  return <CoursePane lesson={lesson} progress={lp} check={{ checking: false, response: null }} />;
}

function show() {
  const r = render(<Pane />);
  unsubscribe.push(progressStore.subscribe(() => r.rerender(<Pane />)));
  return r;
}

describe('CoursePane with scripted runs', () => {
  it('lists each run under its title, before any run', () => {
    progressStore.set(openLesson(emptyProgress(), lesson, 'make'));
    show();
    const right = screen.getByRole('list', { name: 'With the joystick held right for 10 frames' });
    expect(within(right).getByText('The ball moves one column right per frame')).toBeTruthy();
    expect(right.textContent).toContain(
      '$00FB changes by +1 from the frame before, at the end of every frame 6–14',
    );
  });

  it('shows which run failed, at which frame, and the hint keyed to it', () => {
    const e = lesson.exercises.make!;
    const wrong: Record<string, string> = {
      'make-right': 'at the end of frame 6: $00FB went from $14 to $14, expected $15',
      'make-wall': 'at the end of frame 30: $00FB is $14, expected $27',
    };
    const results: CheckResult[] = [
      ...e.checks.map((c) => ({ c, run: undefined as string | undefined })),
      ...e.runs!.flatMap((r) => r.checks.map((c) => ({ c, run: r.title }))),
    ].map(({ c, run }) => ({
      id: c.id,
      title: c.title,
      kind: c.kind,
      status: wrong[c.id] ? 'fail' : 'pass',
      expected: describeCheck(c),
      detail: wrong[c.id] ?? '',
      ...(run ? { run } : {}),
    }));
    const report = { passed: false, results };
    progressStore.set(
      updateLesson(
        openLesson(emptyProgress(), lesson, 'make'),
        lesson,
        recordCheckRun(lesson, 'make', {
          passed: report.passed,
          results: report.results,
          diagnostics: [],
        }),
      ),
    );
    show();
    expect(screen.getByText(/2 \/ 4 passing/)).toBeTruthy();
    const run = document.querySelector('[data-run="right"]')!;
    expect(run.querySelector('h3')!.textContent).toBe('With the joystick held right for 10 frames');
    expect(run.querySelector('h3')!.className).toBe('bad');
    const failing = run.querySelector('[data-check="make-right"]')!;
    expect(failing.getAttribute('data-status')).toBe('fail');
    expect(failing.textContent).toContain(
      'at the end of frame 6: $00FB went from $14 to $14, expected $15',
    );
    expect(document.querySelector('[data-check="uses-dc00"]')!.getAttribute('data-status')).toBe(
      'pass',
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Hints' }));
    fireEvent.click(screen.getByRole('button', { name: /^Show a hint/ }));
    expect(document.querySelector('[data-hint="0"] small')!.textContent).toBe(
      'Hint 1 · about “The ball moves one column right per frame”',
    );
  });
});
