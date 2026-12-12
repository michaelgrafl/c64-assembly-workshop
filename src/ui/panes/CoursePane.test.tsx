// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  emptyProgress,
  lessonProgress,
  loadCourse,
  openLesson,
  recordCheckRun,
  updateLesson,
} from '../../course';
import type { CheckResult } from '../../checks';
import { progressStore } from '../course/progressStore';
import { CoursePane } from './CoursePane';

const lessons = loadCourse();
const l24 = lessons.find((l) => l.id === '2.4')!;

function Pane() {
  const lp = lessonProgress(progressStore.get(), l24);
  return <CoursePane lesson={l24} progress={lp} check={{ checking: false, response: null }} />;
}

const unsubscribe: (() => void)[] = [];
function show() {
  const r = render(<Pane />);
  unsubscribe.push(progressStore.subscribe(() => r.rerender(<Pane />)));
  return r;
}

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
  it('walks the reading steps with Continue', () => {
    show();
    expect(screen.getByRole('heading', { name: 'Counting down' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Recall' }).getAttribute('aria-current')).toBe(
      'step',
    );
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
