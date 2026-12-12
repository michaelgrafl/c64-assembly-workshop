// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { CpuState } from '../../emulator';
import { MEM_CHANGED, MEM_WRITTEN, type MachineStatus } from '../../runtime/protocol';
import {
  canRunToReturn,
  lastMoveText,
  machineSummary,
  pausedPictureText,
} from '../panes/MachinePane';
import { bytesAt, parseAddress } from './format';
import { MemoryView } from './MemoryView';
import { Registers } from './Registers';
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
    expect(cells[17]!.getAttribute('title')).toBe('$0411 = $51 (81) · stored to');
    expect(cells[25]!.getAttribute('title')).toBe('$0419 = $20 (32)');
  });

  it('marks stored-to bytes and bytes that changed without a store differently', () => {
    const marks = new Uint8Array(32);
    marks[3] = MEM_WRITTEN;
    marks[5] = MEM_CHANGED;
    render(<MemoryView addr={0x0400} rows={2} bytes={bytes} changed={marks} />);
    const cells = screen.getAllByRole('cell');
    expect(cells.map((c) => c.className)).toEqual(
      Array.from({ length: 32 }, (_, i) => (i === 3 ? 'w' : i === 5 ? 'chg' : '')),
    );
    expect(cells[3]!.getAttribute('title')).toBe('$0403 = $51 (81) · stored to');
    expect(cells[5]!.getAttribute('title')).toBe('$0405 = $51 (81) · changed without a store');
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

  it('summarises the machine state', () => {
    const s = { running: false, stop: 'pause', cpu: cpu(), fps: 0 } as unknown as MachineStatus;
    expect(machineSummary(s)).toBe('paused at $081C');
    expect(machineSummary({ ...s, stop: 'breakpoint' })).toBe('breakpoint at $081C');
    expect(machineSummary({ ...s, running: true, fps: 50.1 })).toBe('running · 50.1 fps');
  });

  it('offers To rts only while a launched program has started and not returned (T-041)', () => {
    const s = { running: false, stop: 'entry', cpu: cpu(), fps: 0 } as unknown as MachineStatus;
    expect(machineSummary(s)).toBe('paused at $081C');
    expect(canRunToReturn({ ...s, program: null })).toBe(false);
    expect(
      canRunToReturn({ ...s, program: { entry: 0x810, sp: null, returned: false, hook: null } }),
    ).toBe(false);
    expect(
      canRunToReturn({ ...s, program: { entry: 0x810, sp: 0xf6, returned: false, hook: null } }),
    ).toBe(true);
    expect(
      canRunToReturn({ ...s, program: { entry: 0x810, sp: 0xf6, returned: true, hook: null } }),
    ).toBe(false);
    const moved = {
      ...s,
      debug: {
        lastMove: { kind: 'return', stop: 'step', cycles: 14, instructions: 5, interrupts: 0 },
      },
    } as unknown as MachineStatus;
    expect(lastMoveText(moved)).toBe('last to rts: 14 cycles, 5 instructions');
    const out = {
      ...s,
      debug: {
        lastMove: { kind: 'out', stop: 'step', cycles: 61, instructions: 11, interrupts: 0 },
      },
    } as unknown as MachineStatus;
    expect(lastMoveText(out)).toBe('last out: 61 cycles, 11 instructions'); // T-109
    expect(machineSummary({ ...out, running: true, debug: { goal: 'out' } } as never)).toBe(
      'running until this subroutine returns… (❚❚ stops it)',
    );
  });

  it('says where the beam is while paused (T-022)', () => {
    const s = { running: false, raster: { line: 100, cycle: 3 } } as unknown as MachineStatus;
    expect(pausedPictureText(s, 'now')).toBe(
      'Paused with the beam at line 100 of 312. The picture shows memory as it is now; ' +
        'the C64 draws what changed when its beam gets there.',
    );
    expect(pausedPictureText(s, 'beam')).toBe(
      'Paused with the beam at line 100 of 312. What the C64 has drawn so far: ' +
        'above the line this frame, below it still the last one.',
    );
    // Row 0 of the picture is raster line 15; the picture has 272 rows.
    const below = { ...s, raster: { line: 287, cycle: 0 } };
    expect(pausedPictureText(below, 'beam')).toBe(
      'Paused with the beam at line 287, below the visible picture. ' +
        'What you see is the last picture the C64 drew.',
    );
    expect(pausedPictureText({ ...s, raster: { line: 14, cycle: 0 } }, 'now')).toMatch(
      /^Paused with the beam at line 14, above the visible picture\./,
    );
    expect(pausedPictureText({ ...s, running: true }, 'now')).toBe('');
  });
});
