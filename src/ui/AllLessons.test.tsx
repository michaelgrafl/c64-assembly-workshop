// @vitest-environment jsdom
// Every lesson in content/ opens in the app and every step of it renders: in the course pane
// (text, questions, predictions, checks, hints) and in the editor (the exercise's code, or the
// scratchpad). A lesson the UI cannot display would show the LessonBoundary message (role
// "alert"); this test fails on that, and on anything that throws.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  STEP_TITLES,
  answerQuiz,
  answerText,
  emptyProgress,
  exerciseStepFor,
  lessonSteps,
  lockPredictions,
  quizFor,
  setGuess,
  updateLesson,
  type Lesson,
} from '../course';
import { App } from './App';
import { courseLessons, progressStore } from './course/progressStore';

const { lessons, error } = courseLessons();

// CodeMirror measures text with Range rectangles, which jsdom does not implement.
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

/** Every question answered right and every prediction locked in: the "after" views. */
function answered(lesson: Lesson) {
  return updateLesson(emptyProgress(), lesson, (lp) => {
    let next = lp;
    for (const step of lessonSteps(lesson)) {
      for (const q of quizFor(lesson, step)) next = answerQuiz(lesson, q, answerText(q))(next);
    }
    for (const p of lesson.predictions) next = setGuess(p.id, String(p.answer))(next);
    return lockPredictions(lesson)(next);
  });
}

async function walk(lesson: Lesson) {
  window.location.hash = `#/lesson/${lesson.id}`;
  render(<App />);
  const course = screen.getByRole('region', { name: 'Course' });
  expect(within(course).getByRole('heading', { name: lesson.title })).toBeTruthy();
  if (lesson.project) {
    // T-084: a project has no steps: the brief's tab and every milestone's title.
    expect(within(course).getByRole('tab', { name: 'Brief' })).toBeTruthy();
    for (const m of lesson.project.milestones) {
      expect(within(course).getAllByText(new RegExp(m.title)).length).toBeGreaterThan(0);
    }
    expect(within(course).queryByRole('alert')).toBeNull();
    return;
  }
  for (const step of lessonSteps(lesson)) {
    await act(async () => {
      fireEvent.click(within(course).getByRole('button', { name: STEP_TITLES[step] }));
    });
    expect(within(course).getByText(STEP_TITLES[step], { selector: '.steptitle' })).toBeTruthy();
    expect(within(course).queryByRole('alert')).toBeNull();
    // The editor shows the exercise's file, or the scratchpad in a lesson with nothing to run.
    const ex = exerciseStepFor(lesson, step);
    const file = ex ? lesson.exercises[ex]!.starter : 'scratch.asm';
    const editor = screen.getByRole('region', { name: 'Editor' });
    expect(within(editor).getByText(file)).toBeTruthy();
    for (const tab of ['Hints', 'Notes', 'Lesson']) {
      await act(async () => {
        fireEvent.click(within(course).getByRole('tab', { name: tab }));
      });
      expect(within(course).queryByRole('alert')).toBeNull();
    }
  }
}

describe('every lesson in content/', () => {
  it('loads', () => {
    expect(error).toBeNull();
    expect(lessons.length).toBeGreaterThanOrEqual(13);
  });

  it.each(lessons.map((l) => [l.id, l] as const))(
    'lesson %s renders every step, before and after answering',
    async (_id, lesson) => {
      const errors = vi.spyOn(console, 'error');
      progressStore.set(emptyProgress());
      await walk(lesson);
      cleanup();
      progressStore.set(answered(lesson));
      await walk(lesson);
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
    },
  );
});
