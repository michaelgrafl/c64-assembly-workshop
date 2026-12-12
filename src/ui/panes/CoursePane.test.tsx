// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  answerQuiz,
  answerText,
  emptyProgress,
  lessonProgress,
  loadCourse,
  openLesson,
  quizFor,
  recordCheckRun,
  updateLesson,
  type Lesson,
} from '../../course';
import type { CheckResult } from '../../checks';
import { progressStore } from '../course/progressStore';
import { CoursePane } from './CoursePane';

const lessons = loadCourse();
const l24 = lessons.find((l) => l.id === '2.4')!;
const l01 = lessons.find((l) => l.id === '0.1')!;
const l02 = lessons.find((l) => l.id === '0.2')!;

function Pane({ lesson = l24 }: { lesson?: Lesson }) {
  const lp = lessonProgress(progressStore.get(), lesson);
  return <CoursePane lesson={lesson} progress={lp} check={{ checking: false, response: null }} />;
}

const unsubscribe: (() => void)[] = [];
function show(lesson = l24) {
  const r = render(<Pane lesson={lesson} />);
  unsubscribe.push(progressStore.subscribe(() => r.rerender(<Pane lesson={lesson} />)));
  return r;
}

/** The input of the question shown for answering (the first one not settled). */
const openInput = () =>
  document.querySelector<HTMLInputElement>(
    '[data-verdict="open"] input, [data-verdict="bad"] input',
  )!;
const verdict = (id: string) =>
  document.querySelector(`[data-question="${id}"]`)?.getAttribute('data-verdict');

const fail = (id: string): CheckResult => ({
  id,
  title: id,
  kind: 'memory',
  status: 'fail',
  expected: '',
  detail: `${id} detail`,
});

beforeEach(() => progressStore.set(openLesson(emptyProgress(), l24)));
afterEach(() => {
  unsubscribe.splice(0).forEach((u) => u());
  cleanup();
});

describe('CoursePane', () => {
  it('walks the reading steps with Continue, once the Recall questions are answered', () => {
    show();
    expect(screen.getByRole('heading', { name: 'Counting down' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Recall' }).getAttribute('aria-current')).toBe(
      'step',
    );
    const cont = () =>
      screen.getByRole('button', { name: /^Continue → Learn/ }) as HTMLButtonElement;
    expect(cont().disabled).toBe(true);
    expect(screen.getByText('Answer the questions to go on.')).toBeTruthy();
    act(() =>
      progressStore.update((p) =>
        updateLesson(p, l24, (lp) =>
          quizFor(l24, 'recall').reduce((x, q) => answerQuiz(l24, q, answerText(q))(x), lp),
        ),
      ),
    );
    expect(cont().disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /^Continue → Learn/ }));
    expect(progressStore.get().lessons['2.4']!.step).toBe('learn');
    expect(progressStore.get().lessons['2.4']!.done).toEqual(['recall']);
  });

  it('asks for predictions before Run and only accepts numbers', () => {
    progressStore.update((p) => openLesson(p, l24, 'predict'));
    show();
    const cont = screen.getByRole('button', { name: /^Continue → Run/ }) as HTMLButtonElement;
    expect(cont.disabled).toBe(true);
    const inputs = screen.getAllByRole('textbox') as HTMLInputElement[];
    fireEvent.change(inputs[0]!, { target: { value: '40' } });
    fireEvent.change(inputs[1]!, { target: { value: 'zero' } });
    fireEvent.change(inputs[2]!, { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lock in my answers' }));
    expect(screen.getByText(/Write a number/)).toBeTruthy();
    fireEvent.change(inputs[1]!, { target: { value: '$00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lock in my answers' }));
    expect(inputs.every((i) => i.disabled)).toBe(true);
    expect(screen.getByText(/Press Assemble & run to see what the machine says/)).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: /^Continue → Run/ }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('reveals hints one at a time, most specific first, and locks the solution', () => {
    progressStore.update((p) =>
      updateLesson(
        openLesson(p, l24, 'make'),
        l24,
        recordCheckRun(l24, 'make', {
          passed: false,
          results: [fail('white'), fail('rest')],
          diagnostics: [],
        }),
      ),
    );
    show();
    expect(screen.getByText('white detail')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show a hint (3)' }));
    expect(screen.getByText(/Your loop body runs 40 times/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Another hint (2 left)' }));
    expect(screen.getByText(/Which cell is \$D800 \+ 40/)).toBeTruthy();
    expect(screen.queryByText(/Your loop body runs 40 times/)).toBeNull(); // compact: latest only
    expect(screen.getByText(/after 3 attempts \(1 so far\)/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Hints' }));
    expect(screen.getByText(/Your loop body runs 40 times/)).toBeTruthy();
    expect(screen.getByText(/Unlocks after 3 attempts/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show the reference solution' })).toBeNull();
  });

  it('unlocks the reference solution after three attempts', () => {
    const run = recordCheckRun(l24, 'make', { passed: false, results: [], diagnostics: [] });
    progressStore.update((p) =>
      updateLesson(openLesson(p, l24, 'make'), l24, (lp) => run(run(run(lp)))),
    );
    show();
    fireEvent.click(screen.getByRole('tab', { name: 'Hints' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show the reference solution' }));
    expect(screen.getByLabelText('Reference solution').textContent).toBe(
      l24.files['colour-fixed.asm'],
    );
  });

  it('asks the questions of lesson 0.1 one at a time and completes the lesson', () => {
    progressStore.set(openLesson(emptyProgress(), l01));
    show(l01);
    const qs = quizFor(l01, 'learn');
    expect(screen.getByRole('heading', { name: 'Counting in hex and binary' })).toBeTruthy();
    // The table of bit values is rendered as a table.
    expect(document.querySelector('.md table')).toBeTruthy();
    expect(screen.getByText(`0 / ${qs.length} answered`)).toBeTruthy();
    expect(document.querySelectorAll('[data-question]')).toHaveLength(1); // one at a time
    expect(screen.queryByRole('button', { name: /^Next lesson/ })).toBeNull();
    expect(screen.getByText('Answer the questions to go on.')).toBeTruthy();

    // 1. bits in a byte: wrong, then right.
    fireEvent.change(openInput(), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(verdict('bits-in-byte')).toBe('bad');
    expect(screen.getByText(/Not quite/)).toBeTruthy();
    fireEvent.change(openInput(), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(verdict('bits-in-byte')).toBe('ok');
    expect(screen.getByText('✓ Right (on try 2).')).toBeTruthy();

    // 2. %00000101 in decimal: an answer in the wrong notation is not judged.
    fireEvent.change(openInput(), { target: { value: '$05' } });
    fireEvent.submit(openInput().form!);
    expect(screen.getByText(/Answer in decimal/)).toBeTruthy();
    expect(progressStore.get().lessons['0.1']!.quiz!['bin-5']!.tries).toBe(0);
    fireEvent.change(openInput(), { target: { value: '5' } });
    fireEvent.submit(openInput().form!);
    expect(verdict('bin-5')).toBe('ok');
    expect(screen.getByText(/The bits worth 4 and 1 are set/)).toBeTruthy(); // explain

    // 3. give up after a wrong try: the answer and the explanation are shown.
    fireEvent.change(openInput(), { target: { value: '256' } });
    fireEvent.submit(openInput().form!);
    fireEvent.click(screen.getByRole('button', { name: 'or show the answer' }));
    expect(verdict('bin-128')).toBe('shown');
    expect(screen.getByText(/Only the leftmost bit is set/)).toBeTruthy();

    // The rest right, as typed by the learner.
    for (const q of qs.slice(3)) {
      fireEvent.change(openInput(), { target: { value: answerText(q) } });
      fireEvent.submit(openInput().form!);
      expect(verdict(q.id)).toBe('ok');
    }
    expect(screen.getByText(`${qs.length} / ${qs.length} answered`)).toBeTruthy();
    expect(screen.getByText('✓ Lesson complete')).toBeTruthy();
    expect(screen.getByRole('link', { name: /^Next lesson: 0.2/ })).toBeTruthy();
    const lp = progressStore.get().lessons['0.1']!;
    expect(lp.done).toEqual(['learn']);
    expect(lp.quiz!['bits-in-byte']).toEqual({
      answer: '8',
      tries: 2,
      right: true,
      revealed: false,
    });
    expect(lp.quiz!['bin-128']).toMatchObject({ right: false, revealed: true });
  });

  // 0.2 has number questions; the first lesson with a multiple-choice Recall question covers those.
  const withChoice = lessons.find((l) =>
    quizFor(l, 'recall').some((q) => q.answer.kind === 'choice'),
  )!;
  it.each([l02, withChoice])('shows and judges the Recall questions of $id', (lesson) => {
    progressStore.set(openLesson(emptyProgress(), lesson));
    show(lesson);
    const qs = quizFor(lesson, 'recall');
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) {
      if (q.answer.kind === 'choice') {
        const wrong = q.answer.choices.find(
          (_, i) => i !== (q.answer as { correct: number }).correct,
        )!;
        const group = screen.getByRole('group', { name: `Choices: ${q.question}` });
        fireEvent.click(within(group).getByRole('button', { name: wrong }));
        expect(verdict(q.id)).toBe('bad');
        expect(
          (within(group).getByRole('button', { name: wrong }) as HTMLButtonElement).disabled,
        ).toBe(true);
        fireEvent.click(within(group).getByRole('button', { name: answerText(q) }));
      } else {
        fireEvent.change(openInput(), { target: { value: answerText(q) } });
        fireEvent.submit(openInput().form!);
      }
      expect(verdict(q.id)).toBe('ok');
    }
    expect(
      (screen.getByRole('button', { name: /^Continue → Learn/ }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('shows a lesson it cannot display as a message, and the other tabs keep working', () => {
    const broken: Lesson = {
      ...l01,
      id: '9.9',
      quiz: { learn: [{ id: 'x', question: 'Broken?', answer: { kind: 'choice' } as never }] },
    };
    progressStore.set(openLesson(emptyProgress(), broken));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    show(broken);
    expect(screen.getByRole('alert').textContent).toMatch(/Lesson 9.9, Learn can’t be shown/);
    fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
    expect(screen.getByLabelText('Notes')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Hints' }));
    expect(screen.getByText(/This lesson has nothing to run/)).toBeTruthy();
    spy.mockRestore();
    warn.mockRestore();
  });

  it('keeps notes per lesson', async () => {
    show();
    fireEvent.click(screen.getByRole('tab', { name: 'Notes' }));
    await act(async () => {
      fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'dex sets Z' } });
    });
    expect(progressStore.get().lessons['2.4']!.notes).toBe('dex sets Z');
  });

  describe('Copy for AI chat', () => {
    const openHints = () => {
      progressStore.update((p) =>
        updateLesson(
          openLesson(p, l24, 'make'),
          l24,
          recordCheckRun(l24, 'make', {
            passed: false,
            results: [fail('white')],
            diagnostics: [],
          }),
        ),
      );
      show();
      fireEvent.click(screen.getByRole('tab', { name: 'Hints' }));
    };
    afterEach(() => vi.unstubAllGlobals());

    it('copies the export, asking for hints by default', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      vi.stubGlobal('navigator', { clipboard: { writeText } });
      openHints();
      expect(screen.queryByLabelText(/recent trace/)).toBeNull(); // no trace yet
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Copy for AI chat' }));
      });
      expect(screen.getByText(/Copied\. Paste it into your AI chat/)).toBeTruthy();
      const text = (writeText.mock.calls[0] as unknown as [string])[0];
      expect(text).toMatch(/^I'm learning Commodore 64 6502 assembly.*give me hints/);
      expect(text).toContain('## Lesson 2.4: Counting down (Make step)');
      expect(text).toContain('- FAIL: white');
      expect(text).toContain(l24.files['colour.asm']!.trim());
    });

    it('"Just tell me" asks for the answer', async () => {
      const writeText = vi.fn(() => Promise.resolve());
      vi.stubGlobal('navigator', { clipboard: { writeText } });
      openHints();
      fireEvent.click(screen.getByLabelText('Just tell me'));
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Copy for AI chat' }));
      });
      const text = (writeText.mock.calls[0] as unknown as [string])[0];
      expect(text).toMatch(/show me the corrected code/);
    });

    it('shows the text for copying by hand when the clipboard refuses', async () => {
      vi.stubGlobal('navigator', {
        clipboard: { writeText: () => Promise.reject(new Error('Write permission denied.')) },
      });
      openHints();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Copy for AI chat' }));
      });
      expect(
        screen.getByText(/Could not copy automatically \(Write permission denied\.\)/),
      ).toBeTruthy();
      const area = screen.getByLabelText('Text for AI chat') as HTMLTextAreaElement;
      expect(area.value).toContain('## My question');
    });

    it('is not offered in a lesson with nothing to run (0.1): the Hints tab says why', () => {
      progressStore.set(openLesson(emptyProgress(), l01));
      show(l01);
      fireEvent.click(screen.getByRole('tab', { name: 'Hints' }));
      expect(screen.getByText(/This lesson has nothing to run/)).toBeTruthy();
      expect(screen.getByText(/“Copy for AI chat” helps with a program/)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Copy for AI chat' })).toBeNull();
      expect(document.querySelector('[data-slot="copy-for-ai"]')).toBeNull();
    });

    it('is offered in a reading step, for the exercise that comes next', () => {
      show(); // 2.4 opens on Recall
      fireEvent.click(screen.getByRole('tab', { name: 'Hints' }));
      expect(screen.getByRole('heading', { name: 'Hints · Run' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Copy for AI chat' })).toBeTruthy();
    });

    it('falls back as well where there is no clipboard API (insecure context)', async () => {
      vi.stubGlobal('navigator', {});
      openHints();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Copy for AI chat' }));
      });
      expect(screen.getByText(/this page cannot use the clipboard/)).toBeTruthy();
      expect((screen.getByLabelText('Text for AI chat') as HTMLTextAreaElement).value).toContain(
        '## My code',
      );
    });
  });
});
