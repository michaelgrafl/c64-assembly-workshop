// @vitest-environment jsdom
// The raster tool (T-076) in the DOM: it switches recording on while mounted and off when it
// closes, fetches each new frame, and says what the frame's cycles were spent on.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CYCLES_PER_FRAME,
  CYCLES_PER_LINE,
  TAG_IRQ,
  TAG_PART,
  TAG_STOLEN,
  TAG_WAIT,
  type FrameRecord,
} from '../../emulator';
import type { MachineClient } from '../../runtime/client';
import type { MachineStatus } from '../../runtime/protocol';
import { RasterTool, budgetText, irqName, ownLines, tagText } from './RasterTool';
import { frameBudget } from '../../runtime/frame-budget';

afterEach(cleanup);

/** A frame: 504 cycles of part 1 on line 250, 40 stolen, an interrupt, the rest waiting. */
function record(serial: number): FrameRecord {
  const tags = new Uint8Array(CYCLES_PER_FRAME).fill(TAG_WAIT);
  const at = 250 * CYCLES_PER_LINE;
  tags.fill(TAG_PART, at, at + 504);
  tags.fill(TAG_STOLEN, 51 * CYCLES_PER_LINE, 51 * CYCLES_PER_LINE + 40);
  tags.fill(TAG_IRQ, 100 * CYCLES_PER_LINE, 100 * CYCLES_PER_LINE + 50);
  return {
    serial,
    frame: 100 + serial,
    complete: true,
    tags,
    events: [
      { kind: 'irq', line: 100, cycle: 2, handler: 0xff48, pc: 0x0810, latch: 0x81 },
      { kind: 'write', line: 100, cycle: 40, reg: 0x21, value: 2, pc: 0x0840, irqLine: 100 },
    ],
    lostEvents: 0,
    irqLine: 100,
    irqMask: 1,
    counts: new Map(),
  };
}

function fakeClient() {
  const calls: { op: string; map?: Uint8Array | null }[] = [];
  let serial = 0;
  const client = {
    call: (cmd: { op: string; map?: Uint8Array | null }) => {
      calls.push(cmd);
      return Promise.resolve(cmd.op === 'lastFrame' ? record(serial) : undefined);
    },
  } as unknown as MachineClient;
  return { client, calls, setSerial: (n: number) => (serial = n) };
}

const status = (frameSerial: number | null) =>
  ({
    running: true,
    frameSerial,
    raster: { line: 0, cycle: 0 },
    cpu: { cycles: 0 },
  }) as unknown as MachineStatus;

describe('irqName (T-141)', () => {
  it('names an interrupt by what pulled the IRQ line', () => {
    expect(irqName(0x81)).toBe('raster interrupt');
    expect(irqName(0x01)).toBe('CIA 1 interrupt'); // latched at the compare line, not enabled
    expect(irqName(0x00)).toBe('CIA 1 interrupt');
    expect(irqName(0x82)).toBe('VIC-II interrupt'); // a sprite collision interrupt
  });
});

describe('RasterTool', () => {
  it('records while open, shows the budget and the events, and stops when closed', async () => {
    const { client, calls, setSerial } = fakeClient();
    const props = { client, running: true, labels: {}, debug: null };
    const { rerender, unmount } = render(<RasterTool {...props} status={status(0)} />);
    expect(calls[0]?.op).toBe('recordFrames');
    expect(calls[0]?.map?.length).toBe(0x10000);
    setSerial(1);
    await act(async () => rerender(<RasterTool {...props} status={status(1)} />));
    expect(screen.getByTestId('frame-budget').textContent).toContain(
      'your code uses 504 of 19 656 cycles (2.6%)',
    );
    const list = screen.getByTestId('raster-events').textContent!;
    expect(list).toContain('your code ran on lines 250–257');
    expect(list).toContain('raster interrupt at line 100');
    expect(list).toContain('$D021 ← $02 (background colour)');
    expect(calls.filter((c) => c.op === 'lastFrame')).toHaveLength(1);
    unmount();
    expect(calls.at(-1)).toEqual({ op: 'recordFrames', map: null });
  });

  it('words', () => {
    const r = record(1);
    const b = frameBudget(r);
    expect(budgetText(b)).toBe('your code uses 504 of 19 656 cycles (2.6%)');
    expect(ownLines(r.tags)).toEqual([[250, 257]]);
    expect(tagText(TAG_WAIT, [])).toBe('your wait loop');
    expect(tagText(TAG_PART, [{ id: 1, name: 'work', file: 'a.asm', start: 0 }])).toBe(
      'your code (work)',
    );
  });
});
