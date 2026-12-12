// @vitest-environment jsdom
// T-115: in a project the Hints tab shows the current milestone by default, and any passed
// milestone's hints and (unlocked) reference solution on request: from the Milestone menu in the
// Hints tab, or from "Hints and reference solution →" under a passed milestone in the Brief.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyProgress, lessonProgress, updateLesson, type LessonUpdate } from '../../course';
import { loadFixtures } from '../../course/fixtures';
import { CoursePane, type CheckState } from '../panes/CoursePane';
import { hintsMilestones } from './ProjectView';

const lesson = loadFixtures().find((l) => l.id === '5.91')!;
const check: CheckState = { checking: false, response: null };

afterEach(cleanup);

/** Progress with the given milestones passed (one test run each), and `seen` solutions seen. */
function progress(passed: string[], seen: string[] = []) {
  const f: LessonUpdate = (lp) => ({
    ...lp,
    milestones: Object.fromEntries(
      passed.map((id) => [
        id,
        { attempts: 1, passed: true, hints: [], solutionSeen: seen.includes(id) },
      ]),
    ),
  });
  return lessonProgress(updateLesson(emptyProgress(), lesson, f), lesson);
}

const course = () => screen.getByRole('region', { name: 'Course' });
const openHints = () => fireEvent.click(within(course()).getByRole('tab', { name: 'Hints' }));
const title = () => within(course()).getByRole('heading', { level: 1 }).textContent;

describe('reference solutions of passed milestones (T-115)', () => {
  it('offers the passed milestones and the current one, not later ones', () => {
    expect(hintsMilestones(lesson, progress([]))).toEqual([0]);
    expect(hintsMilestones(lesson, progress(['frame-loop']))).toEqual([0, 1]);
    expect(hintsMilestones(lesson, progress(['frame-loop', 'draw', 'move']))).toEqual([0, 1, 2]);
  });

  it('shows the current milestone by default, with no menu before one has passed', () => {
    render(<CoursePane lesson={lesson} progress={progress([])} check={check} />);
    openHints();
    expect(title()).toBe('Hints · milestone 1: A frame loop');
    expect(within(course()).queryByRole('combobox', { name: 'Milestone' })).toBeNull();
  });

  it('switches to a passed milestone in the Hints tab; its solution is unlocked', () => {
    render(<CoursePane lesson={lesson} progress={progress(['frame-loop'])} check={check} />);
    openHints();
    expect(title()).toBe('Hints · milestone 2: Draw the paddle');
    const menu = within(course()).getByRole('combobox', { name: 'Milestone' });
    expect(
      within(menu)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['1 · A frame loop ✓', '2 · Draw the paddle (current)']);
    expect(screen.getByText(/Unlocks after 3 test runs/)).toBeTruthy();
    fireEvent.change(menu, { target: { value: 'frame-loop' } });
    expect(title()).toBe('Hints · milestone 1: A frame loop');
    expect(screen.getByRole('button', { name: 'Show the reference solution' })).toBeTruthy();
    // Back to the tabs: the current milestone again.
    fireEvent.click(within(course()).getByRole('tab', { name: 'Brief' }));
    openHints();
    expect(title()).toBe('Hints · milestone 2: Draw the paddle');
  });

  it('opens a passed milestone from the Brief, showing its seen solution', () => {
    render(
      <CoursePane
        lesson={lesson}
        progress={progress(['frame-loop'], ['frame-loop'])}
        check={check}
      />,
    );
    // A passed milestone is folded; open it, then follow its link.
    fireEvent.click(within(course()).getByRole('button', { name: /1 · A frame loop/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Hints and reference solution →' }));
    expect(title()).toBe('Hints · milestone 1: A frame loop');
    expect(
      within(course()).getByRole('heading', { name: 'Reference solution · milestone 1' }),
    ).toBeTruthy();
    expect(course().textContent).toContain(lesson.files['frame-loop/main.asm']!.split('\n')[0]);
    // The current milestone has no such link: its hints are in the Brief already.
    fireEvent.click(within(course()).getByRole('tab', { name: 'Brief' }));
    expect(screen.queryByRole('button', { name: 'Hints and reference solution →' })).toBeNull();
  });
});
