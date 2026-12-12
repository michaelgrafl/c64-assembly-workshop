// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { parseRoute } from './useHashRoute';
import { clampWidths, MIN_PANE_WIDTH } from './Workbench';

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('App shell', () => {
  it('renders the top bar and the three panes', () => {
    render(<App />);
    expect(screen.getByText('C64 ASSEMBLY WORKSHOP')).toBeTruthy();
    for (const name of ['Course', 'Editor', 'C64']) {
      expect(screen.getByRole('region', { name })).toBeTruthy();
    }
    // Two between the panes, one between the C64 screen and its tools (T-095).
    const separators = screen.getAllByRole('separator');
    expect(separators.map((s) => s.getAttribute('aria-label'))).toEqual([
      'Resize course pane',
      'Resize C64 pane',
      'Resize C64 screen',
    ]);
  });

  it('shows the course map on #/map', async () => {
    render(<App />);
    await act(async () => {
      window.location.hash = '#/map';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(screen.getByRole('heading', { name: /to Breakout/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Editor' })).toBeNull();
  });
});

describe('parseRoute', () => {
  it.each([
    ['', { page: 'lesson', lesson: null }],
    ['#/', { page: 'lesson', lesson: null }],
    ['#/map', { page: 'map' }],
    ['#/review', { page: 'review' }],
    ['#map', { page: 'map' }],
    ['#/lesson/2.3', { page: 'lesson', lesson: '2.3' }],
    ['#/lesson/2.10/', { page: 'lesson', lesson: '2.10' }],
    ['#/nope', { page: 'lesson', lesson: null }],
  ])('%j → %j', (hash, route) => expect(parseRoute(hash)).toEqual(route));
});

describe('clampWidths', () => {
  it('keeps panes above the minimum', () => {
    expect(clampWidths({ course: 10, machine: 10 }, 1440)).toEqual({
      course: MIN_PANE_WIDTH,
      machine: MIN_PANE_WIDTH,
    });
  });

  it('leaves room for the editor', () => {
    const w = clampWidths({ course: 2000, machine: 496 }, 1440);
    expect(w.course).toBe(1440 - 496 - 320);
  });
});
