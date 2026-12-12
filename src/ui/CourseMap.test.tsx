// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  EXERCISE_STEPS,
  answerText,
  cardKey,
  emptyExerciseProgress,
  emptyLessonProgress,
  emptyProgress,
  loadCourse,
  type Lesson,
  type Progress,
} from '../course';
import { App } from './App';
import { progressStore } from './course/progressStore';

const lessons = loadCourse();
const byId = (id: string) => lessons.find((l) => l.id === id)!;

function completed(...ls: Lesson[]): Progress {
  const p = emptyProgress();
  for (const l of ls) {
    const lp = emptyLessonProgress(l);
    for (const s of EXERCISE_STEPS) {
      if (l.exercises[s])
        lp.exercises[s] = { ...emptyExerciseProgress(), attempts: 1, passed: true };
    }
    // Complete also means every quiz question settled (T-021): answered right the first time.
    lp.quiz = Object.fromEntries(
      Object.values(l.quiz)
        .flatMap((qs) => qs ?? [])
        .map((q) => [q.id, { answer: answerText(q), tries: 1, right: true, revealed: false }]),
    );
    p.lessons[l.id] = lp;
  }
  return p;
}

beforeEach(() => progressStore.set(emptyProgress()));
afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('course map', () => {
  it('shows every planned module, the unwritten ones marked', () => {
    window.location.hash = '#/map';
    render(<App />);
    const cards = document.querySelectorAll('[data-module]');
    expect(cards).toHaveLength(12);
    const unwritten = [...cards].filter((c) => c.getAttribute('data-status') === 'unwritten');
    expect(unwritten.map((c) => c.getAttribute('data-module'))).toEqual([
      '3',
      '4',
      '5',
      '6',
      'pong',
      '7',
      '8',
      '9',
      '10',
    ]);
    expect(within(unwritten[0] as HTMLElement).getByText('not yet written')).toBeTruthy();
    expect(screen.getByText(/Complete a lesson/)).toBeTruthy();
  });

  it('reflects stored progress: modules, instructions, landmarks, review due', () => {
    const p = completed(...lessons.filter((l) => l.module === 0));
    p.current = '1.1';
    progressStore.set(p);
    window.location.hash = '#/map';
    render(<App />);
    expect(document.querySelector('[data-module="0"]')!.getAttribute('data-status')).toBe('done');
    expect(document.querySelector('[data-module="1"]')!.getAttribute('data-status')).toBe(
      'current',
    );
    expect(document.querySelector('[data-op="sta"]')!.className).toBe('introduced');
    expect(document.querySelector('[data-op="tax"]')!.className).toBe('not-yet');
    expect(document.querySelector('[data-address="$D020"]')!.className).toBe('introduced');
    expect(screen.getByRole('heading', { name: /Instruction set · 5 of 56/ })).toBeTruthy();
    const due = Number(screen.getByTestId('review-due').textContent);
    expect(due).toBe(6);
    expect(screen.getByRole('link', { name: /Review due 6/ })).toBeTruthy();
  });

  it('lists the exercises that took many check runs', () => {
    const p = completed(byId('2.4'));
    p.lessons['2.4']!.exercises.make!.attempts = 5;
    progressStore.set(p);
    window.location.hash = '#/map';
    render(<App />);
    const list = screen.getByRole('list', { name: 'Exercises with the most check runs' });
    expect(list.textContent).toBe('2.4 Make: 5 check runs');
  });
});

describe('review session', () => {
  it('asks the due questions, records answers and ends with a summary', () => {
    const l03 = byId('0.3');
    progressStore.set(completed(l03));
    window.location.hash = '#/review';
    render(<App />);
    expect(screen.getByLabelText('Question number').textContent).toBe(`1 of ${l03.review.length}`);

    // First question wrong, the rest right.
    for (const [i, q] of l03.review.entries()) {
      const card = screen.getByRole('region', { name: 'Review question' });
      expect(card.getAttribute('data-review')).toBe(cardKey(l03, q));
      const answer = i === 0 ? 'nonsense' : answerText(q);
      if (q.answer.kind === 'choice') {
        fireEvent.click(within(card).getByRole('button', { name: answer }));
      } else {
        fireEvent.change(within(card).getByLabelText('Your answer'), {
          target: { value: answer },
        });
        fireEvent.click(within(card).getByRole('button', { name: 'Check' }));
      }
      expect(screen.getByRole('status').textContent).toMatch(i === 0 ? /Not quite/ : /Right/);
      fireEvent.click(screen.getByRole('button', { name: /Next question|Finish/ }));
    }
    expect(screen.getByTestId('review-summary').textContent).toBe(
      `${l03.review.length - 1} right, 1 to repeat tomorrow.`,
    );
    const cards = progressStore.get().review!.cards;
    expect(Object.keys(cards)).toHaveLength(l03.review.length);
    expect(cards[cardKey(l03, l03.review[0]!)]).toMatchObject({ box: 1, wrong: 1 });
    expect(cards[cardKey(l03, l03.review[1]!)]).toMatchObject({ box: 2, right: 1 });
    // Nothing is due any more.
    expect(screen.getByRole('link', { name: /Review due 0/ })).toBeTruthy();
  });

  it('can skip a question or end early without recording anything', () => {
    progressStore.set(completed(byId('0.3')));
    window.location.hash = '#/review';
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByLabelText('Question number').textContent).toMatch(/^2 of/);
    fireEvent.click(screen.getByRole('button', { name: 'End review' }));
    expect(screen.getByTestId('review-summary').textContent).toMatch(/0 right, 0 to repeat/);
    expect(progressStore.get().review).toBeUndefined();
  });
});
