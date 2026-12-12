// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Splitter } from './Splitter';

afterEach(cleanup);

describe('Splitter', () => {
  it('between panes side by side: left and right arrows', () => {
    const onDrag = vi.fn();
    render(<Splitter label="s" onDrag={onDrag} onReset={() => {}} />);
    const s = screen.getByRole('separator', { name: 's' });
    expect(s.getAttribute('aria-orientation')).toBe('vertical');
    fireEvent.keyDown(s, { key: 'ArrowRight' });
    fireEvent.keyDown(s, { key: 'ArrowLeft' });
    fireEvent.keyDown(s, { key: 'ArrowDown' });
    expect(onDrag.mock.calls).toEqual([[16], [-16]]);
  });

  it('between areas stacked top to bottom (T-095): up and down arrows, double-click resets', () => {
    const onDrag = vi.fn();
    const onReset = vi.fn();
    render(<Splitter label="s" orientation="horizontal" onDrag={onDrag} onReset={onReset} />);
    const s = screen.getByRole('separator', { name: 's' });
    expect(s.getAttribute('aria-orientation')).toBe('horizontal');
    expect(s.className).toBe('splitter rows');
    fireEvent.keyDown(s, { key: 'ArrowDown' });
    fireEvent.keyDown(s, { key: 'ArrowUp' });
    fireEvent.keyDown(s, { key: 'ArrowRight' });
    fireEvent.doubleClick(s);
    expect(onDrag.mock.calls).toEqual([[16], [-16]]);
    expect(onReset).toHaveBeenCalledOnce();
  });
});
