// @vitest-environment jsdom
// T-078: the Reference tab in the course pane.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  emptyLessonProgress,
  emptyProgress,
  lessonProgress,
  loadCourse,
  openLesson,
  type Lesson,
} from '../../course';
import { progressStore } from '../course/progressStore';
import { CoursePane } from '../panes/CoursePane';

const lessons = loadCourse();
const l21 = lessons.find((l) => l.id === '2.1')!;
const l02 = lessons.find((l) => l.id === '0.2')!;

function Pane({ lesson }: { lesson: Lesson }) {
  const lp = lessonProgress(progressStore.get(), lesson);
  return <CoursePane lesson={lesson} progress={lp} check={{ checking: false, response: null }} />;
}

function show(lesson = l21) {
  render(<Pane lesson={lesson} />);
  fireEvent.click(screen.getByRole('tab', { name: 'Reference' }));
}

const search = (q: string) =>
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search the reference' }), {
    target: { value: q },
  });
const item = (ref: string) => document.querySelector<HTMLElement>(`li[data-ref="${ref}"]`);

// The learner worked in 0.2 (it has saved progress) and has 2.1 on screen.
beforeEach(() => {
  const p = emptyProgress();
  p.lessons['0.2'] = emptyLessonProgress(l02);
  progressStore.set(openLesson(p, l21));
});
afterEach(cleanup);

describe('Reference tab', () => {
  it('sits between Hints and Notes', () => {
    render(<Pane lesson={l21} />);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Lesson',
      'Hints',
      'Reference',
      'Notes',
    ]);
  });

  it('lists all 56 instructions and every landmark, hiding nothing', () => {
    show();
    expect(
      within(screen.getByRole('list', { name: 'Instructions' })).getAllByRole('listitem'),
    ).toHaveLength(56);
    expect(item('$d020')).not.toBeNull();
    expect(item('$d418')).not.toBeNull();
  });

  it('opens adc when searched for, with its modes, bytes, cycles and flags', () => {
    show();
    search('adc');
    const adc = item('adc')!;
    expect(within(adc).getByRole('button').getAttribute('aria-expanded')).toBe('true');
    const rows = within(adc).getAllByRole('row').slice(1);
    expect(rows.map((r) => r.querySelector('td.mono')!.textContent)).toEqual([
      'adc #$0f',
      'adc $fb',
      'adc $fb,x',
      'adc $c000',
      'adc $0400,x',
      'adc $0400,y',
      'adc ($fb,x)',
      'adc ($fb),y',
    ]);
    expect(rows[0]!.textContent).toBe('immediateadc #$0f$6922');
    expect(rows[4]!.textContent).toContain('4*');
    expect(adc.textContent).toContain('Flags: N V Z C from the result');
    expect(adc.textContent).toContain('Trust C, not Z');
  });

  it('dims what the learner has not met and names the lesson that introduces it', () => {
    show();
    // lda (0.2, worked in) and bne (2.1, on screen) are met, adc (3.1) is not.
    expect(item('lda')!.className).not.toContain('notyet');
    expect(item('bne')!.className).not.toContain('notyet');
    const adc = item('adc')!;
    expect(adc.className).toContain('notyet');
    const chip = within(adc).getByRole('link');
    expect(chip.textContent).toBe('3.1');
    expect(chip.getAttribute('aria-label')).toBe('Comes in lesson 3.1, Adding with carry');
    expect(chip.getAttribute('href')).toBe('#/lesson/3.1');
    // No lesson introduces bit yet.
    expect(item('bit')!.className).toContain('notyet');
    expect(within(item('bit')!).getByText('later')).toBeTruthy();
    // Memory: $D020 comes in 0.3, not opened.
    expect(item('$d020')!.className).toContain('notyet');
    expect(within(item('$d020')!).getByRole('link').getAttribute('href')).toBe('#/lesson/0.3');
    expect(item('$0810')!.className).not.toContain('notyet');
  });

  it('searches words and addresses', () => {
    show();
    search('carry');
    expect(item('clc')).not.toBeNull();
    expect(item('lda')).toBeNull();
    search('d020');
    expect(item('$d020')).not.toBeNull();
    expect(item('$d021')).toBeNull();
    search('nothing like this');
    expect(screen.getByText(/Nothing matches/)).toBeTruthy();
  });

  it('opens and closes an instruction by its row, and keeps the search across tabs', () => {
    show();
    search('load');
    const lda = within(item('lda')!).getByRole('button');
    expect(lda.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(lda);
    expect(within(item('lda')!).getByRole('button').getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Reference' }));
    expect(
      (screen.getByRole('searchbox', { name: 'Search the reference' }) as HTMLInputElement).value,
    ).toBe('load');
    expect(within(item('lda')!).getByRole('button').getAttribute('aria-expanded')).toBe('true');
  });

  it('opens the entry of an instruction clicked in the lesson text', () => {
    progressStore.set(openLesson(emptyProgress(), l21, 'learn'));
    render(<Pane lesson={l21} />);
    const code = document.querySelector<HTMLElement>('.md code[data-ref="dex"]');
    expect(code).not.toBeNull();
    fireEvent.click(code!);
    expect(screen.getByRole('tab', { name: 'Reference' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(within(item('dex')!).getByRole('button').getAttribute('aria-expanded')).toBe('true');
  });

  it('is in a project’s tab row too', () => {
    const project = lessons.find((l) => l.project);
    if (!project) return; // no project lesson written yet
    progressStore.set(openLesson(emptyProgress(), project));
    render(<Pane lesson={project} />);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Brief',
      'Hints',
      'Reference',
      'Notes',
    ]);
  });
});
