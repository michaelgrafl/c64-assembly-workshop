// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useMemo } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MemoryRange } from '../../runtime/protocol';
import type { DebuggerState } from '../debugger/useDebugger';
import { TOOLS } from './index';
import { ToolBar, useToolState, useWatch, type MachineTool, type ToolProps } from './kit';
import { TOOL_KEY, ToolTabs } from './ToolTabs';

afterEach(cleanup);
beforeEach(() => localStorage.clear());

function Counter() {
  const [n, setN] = useToolState('test.counter', 0);
  return (
    <button type="button" onClick={() => setN(n + 1)}>
      count {n}
    </button>
  );
}

function Picker() {
  const [addr, setAddr] = useToolState('test.addr', 0x1000);
  const ranges = useMemo<MemoryRange[]>(() => [{ addr, length: 4 }], [addr]);
  useWatch(ranges);
  return (
    <ToolBar>
      <button type="button" onClick={() => setAddr(addr + 0x100)}>
        next page
      </button>
    </ToolBar>
  );
}

const FAKE: MachineTool[] = [
  { id: 'counter', title: 'Counter', Component: Counter },
  {
    id: 'picker',
    title: 'Picker',
    Component: Picker,
    needs: { memory: [{ addr: 0xd000, length: 0x2f }] },
  },
  { id: 'dbg', title: 'Debug only', Component: () => <p>debug</p>, needs: { debugger: true } },
];

const props: ToolProps = { client: null, status: null, running: false, labels: {}, debug: null };
const debug = {} as DebuggerState;

describe('ToolTabs', () => {
  it('shows every tool as a tab, the first one open, and hides tools whose needs are unmet', () => {
    render(<ToolTabs {...props} tools={FAKE} onRanges={() => {}} />);
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent);
    expect(tabs).toEqual(['Counter', 'Picker']);
    expect(screen.getByRole('tab', { name: 'Counter' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel', { name: 'Counter' })).toBeTruthy();
    cleanup();
    render(<ToolTabs {...props} debug={debug} tools={FAKE} onRanges={() => {}} />);
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });

  it('asks for the memory of the open tool only, and drops it when the tab closes', () => {
    const onRanges = vi.fn<(r: readonly MemoryRange[]) => void>();
    render(<ToolTabs {...props} tools={FAKE} onRanges={onRanges} />);
    expect(onRanges.mock.lastCall![0]).toEqual([]);
    fireEvent.click(screen.getByRole('tab', { name: 'Picker' }));
    expect(onRanges.mock.lastCall![0]).toEqual([
      { addr: 0xd000, length: 0x2f },
      { addr: 0x1000, length: 4 },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'next page' }));
    expect(onRanges.mock.lastCall![0]).toEqual([
      { addr: 0xd000, length: 0x2f },
      { addr: 0x1100, length: 4 },
    ]);
    fireEvent.click(screen.getByRole('tab', { name: 'Counter' }));
    expect(onRanges.mock.lastCall![0]).toEqual([]);
    expect(screen.queryByRole('button', { name: 'next page' })).toBeNull();
  });

  it('keeps a tool’s state while its tab is closed', () => {
    render(<ToolTabs {...props} tools={FAKE} onRanges={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'count 0' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Picker' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Counter' }));
    expect(screen.getByRole('button', { name: 'count 1' })).toBeTruthy();
  });

  it('remembers the chosen tab in localStorage and opens it next time', () => {
    render(<ToolTabs {...props} tools={FAKE} onRanges={() => {}} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Picker' }));
    expect(localStorage.getItem(TOOL_KEY)).toBe('picker');
    cleanup();
    render(<ToolTabs {...props} tools={FAKE} onRanges={() => {}} />);
    expect(screen.getByRole('tab', { name: 'Picker' }).getAttribute('aria-selected')).toBe('true');
  });

  it('falls back to the first tab when the remembered tool is not shown', () => {
    localStorage.setItem(TOOL_KEY, 'dbg');
    render(<ToolTabs {...props} tools={FAKE} onRanges={() => {}} />);
    expect(screen.getByRole('tab', { name: 'Counter' }).getAttribute('aria-selected')).toBe('true');
  });

  it('moves between tabs with the arrow keys', () => {
    render(<ToolTabs {...props} tools={FAKE} onRanges={() => {}} />);
    act(() => screen.getByRole('tab', { name: 'Counter' }).focus());
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Counter' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Picker' }).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Picker' }));
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Picker' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Counter' }).getAttribute('aria-selected')).toBe('true');
  });

  it('lists the existing views in their old order, with unique ids', () => {
    expect(TOOLS.map((t) => t.title)).toEqual([
      'Memory',
      'Watch',
      'Stack',
      'Trace',
      'Raster',
      'Sprites',
      'Characters',
      'SID',
    ]);
    expect(new Set(TOOLS.map((t) => t.id)).size).toBe(TOOLS.length);
  });

  it('the memory tool watches the 256 bytes it shows and puts its address field in the strip', () => {
    const onRanges = vi.fn<(r: readonly MemoryRange[]) => void>();
    render(<ToolTabs {...props} labels={{ start: 0x0810 }} onRanges={onRanges} />);
    expect(onRanges.mock.lastCall![0]).toEqual([{ addr: 0x0400, length: 256 }]);
    const input = screen.getByLabelText('Memory address or label');
    fireEvent.change(input, { target: { value: 'start' } });
    fireEvent.blur(input);
    expect(onRanges.mock.lastCall![0]).toEqual([{ addr: 0x0810, length: 256 }]);
    fireEvent.click(screen.getByRole('tab', { name: 'Stack' }));
    expect(onRanges.mock.lastCall![0]).toEqual([{ addr: 0x0100, length: 256 }]);
    expect(screen.queryByLabelText('Memory address or label')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Watch' }));
    expect(onRanges.mock.lastCall![0]).toEqual([
      { addr: 0xd020, length: 1 },
      { addr: 0xd021, length: 1 },
    ]);
  });
});
