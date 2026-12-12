// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { CpuState } from '../../emulator';
import type { MachineStatus } from '../../runtime/protocol';
import { machineSummary } from '../panes/MachinePane';
import { bytesAt, parseAddress } from './format';
import { MemoryView } from './MemoryView';
import { Registers } from './Registers';
import { keyToC64Text } from './Screen';
import { StackView } from './StackView';

afterEach(cleanup);

describe('MemoryView', () => {
  const bytes = Uint8Array.from({ length: 32 }, (_, i) => (i < 20 ? 0x51 : 0x20));
  const changed = Uint8Array.from({ length: 32 }, (_, i) => (i < 20 ? 1 : 0));

  it('shows 16 bytes per row with row addresses', () => {
    render(<MemoryView addr={0x0400} rows={2} bytes={bytes} changed={changed} />);
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toBe('0400  51 51 51 51 51 51 51 51 51 51 51 51 51 51 51 51');
    expect(rows[1]!.textContent).toBe('0410  51 51 51 51 20 20 20 20 20 20 20 20 20 20 20 20');
  });

  it('highlights exactly the changed bytes', () => {
    render(<MemoryView addr={0x0400} rows={2} bytes={bytes} changed={changed} />);
    const cells = screen.getAllByRole('cell');
    expect(cells).toHaveLength(32);
    expect(cells.map((c) => (c.classList.contains('w') ? 1 : 0))).toEqual([...changed]);
    expect(cells[17]!.getAttribute('title')).toBe('$0411 = $51 (81)');
  });

  it('says when there is no data yet', () => {
    render(<MemoryView addr={0} rows={2} bytes={null} changed={null} />);
    expect(screen.getByText(/waiting/)).toBeTruthy();
  });
});

const cpu = (over: Partial<CpuState> = {}): CpuState => ({
  a: 0x51,
  x: 0x28,
  y: 0,
  sp: 0xf6,
  pc: 0x081c,
  flags: 0b00100011,
  cycles: 0,
  atBoundary: true,
  ...over,
});

describe('Registers', () => {
  it('shows values and highlights the ones that changed', () => {
    const { container } = render(
      <Registers cpu={cpu()} base={cpu({ x: 0x27, flags: 0b00100001 })} />,
    );
    const text = (r: string) => container.querySelector(`[data-reg="${r}"] b`)?.textContent;
    expect([text('A'), text('X'), text('Y'), text('SP'), text('PC')]).toEqual([
      '$51',
      '$28',
      '$00',
      '$F6',
      '$081C',
    ]);
    const chg = [...container.querySelectorAll('.reg.chg')].map((e) => e.getAttribute('data-reg'));
    expect(chg).toEqual(['X', 'P']);
    const set = [...container.querySelectorAll('.flags span.s')].map((e) => e.textContent);
    expect(set).toEqual(['Z', 'C']);
  });
});

describe('StackView', () => {
  it('lists the used part of page 1, top first', () => {
    const page = new Uint8Array(256);
    page[0xfe] = 0x12;
    page[0xff] = 0x34;
    const { container } = render(<StackView sp={0xfd} page={page} changed={new Uint8Array(256)} />);
    const rows = [...container.querySelectorAll('.hexrow')].map((r) => r.textContent);
    expect(rows).toEqual([
      'SP = $FD next push goes to $01FD · 2 bytes used',
      '01FE 12   ← top',
      '01FF 34',
    ]);
  });
});

describe('helpers', () => {
  it('parses addresses and labels', () => {
    expect(parseAddress('$d020')).toBe(0xd020);
    expect(parseAddress('0400')).toBe(0x0400);
    expect(parseAddress('#1024')).toBe(1024);
    expect(parseAddress('loop', { loop: 0x0812 })).toBe(0x0812);
    expect(parseAddress('nope')).toBeNull();
    expect(parseAddress('$10000')).toBeNull();
  });

  it('finds bytes in the watched ranges', () => {
    const status = {
      memory: [
        { addr: 0x100, bytes: new Uint8Array([1, 2, 3]), changed: new Uint8Array([0, 1, 0]) },
      ],
    } as unknown as MachineStatus;
    expect([...bytesAt(status, 0x101, 2)!.bytes]).toEqual([2, 3]);
    expect(bytesAt(status, 0x102, 2)).toBeNull();
  });

  it('maps browser keys to C64 typing', () => {
    expect(keyToC64Text('a')).toBe('A');
    expect(keyToC64Text('A')).toBe('a');
    expect(keyToC64Text('Enter')).toBe('\r');
    expect(keyToC64Text('4')).toBe('4');
    expect(keyToC64Text('Shift')).toBeNull();
    expect(keyToC64Text('{')).toBeNull();
  });

  it('summarises the machine state', () => {
    const s = { running: false, stop: 'pause', cpu: cpu(), fps: 0 } as unknown as MachineStatus;
    expect(machineSummary(s)).toBe('paused at $081C');
    expect(machineSummary({ ...s, stop: 'breakpoint' })).toBe('breakpoint at $081C');
    expect(machineSummary({ ...s, running: true, fps: 50.1 })).toBe('running · 50.1 fps');
  });
});
