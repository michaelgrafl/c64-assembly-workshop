// @vitest-environment jsdom
// The SID tool (T-077) in the DOM: it switches the write log on while mounted and off when it
// closes, and shows a voice's settings and the recent writes from the worker's report.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CYCLES_PER_FRAME, type SidState, type SidWrite } from '../../../emulator';
import type { MachineClient } from '../../../runtime/client';
import type { MachineStatus, SidReport } from '../../../runtime/protocol';
import { SidTool, agoText, phaseText } from './SidTool';
import { voice } from '../../../emulator/sid';

afterEach(cleanup);

function state(): SidState {
  const regs = new Uint8Array(25);
  // voice 1: A4 ($1D45), triangle + gate, A=0 D=0 S=15 R=4; volume 15
  regs.set([0x45, 0x1d, 0x00, 0x08, 0x11, 0x00, 0xf4], 0);
  regs[24] = 0x0f;
  return { regs, envelope: [255, 0, 0], phase: ['decay', 'off', 'off'], osc3: 0 };
}

const NOW = 100 * CYCLES_PER_FRAME;
const writes: SidWrite[] = [
  {
    serial: 1,
    cycles: NOW - 3 * CYCLES_PER_FRAME,
    frame: 97,
    line: 120,
    cycle: 5,
    reg: 0x18,
    value: 0x0f,
    pc: 0x0812,
  },
  {
    serial: 2,
    cycles: NOW - 3 * CYCLES_PER_FRAME + 30,
    frame: 97,
    line: 120,
    cycle: 35,
    reg: 0x04,
    value: 0x11,
    pc: 0x0830,
  },
];

function fakeClient() {
  const calls: { op: string; on?: boolean }[] = [];
  const client = {
    call: (cmd: { op: string; on?: boolean }) => {
      calls.push(cmd);
      const r: SidReport = { state: state(), writes, cycles: NOW };
      return Promise.resolve(cmd.op === 'sid' ? r : undefined);
    },
  } as unknown as MachineClient;
  return { client, calls };
}

const status = () => ({ running: true, sidSerial: 2 }) as unknown as MachineStatus;

describe('SidTool', () => {
  it('logs while open and stops when closed', async () => {
    const { client, calls } = fakeClient();
    const r = render(
      <SidTool client={client} status={status()} running labels={{}} debug={null} />,
    );
    await act(async () => {});
    expect(calls.filter((c) => c.op === 'recordSid')).toEqual([{ op: 'recordSid', on: true }]);
    r.unmount();
    expect(calls.filter((c) => c.op === 'recordSid').at(-1)).toEqual({
      op: 'recordSid',
      on: false,
    });
  });

  it("shows a voice's frequency, note, waveform, gate, ADSR and envelope phase", async () => {
    const { client } = fakeClient();
    render(<SidTool client={client} status={status()} running labels={{}} debug={null} />);
    const v1 = await screen.findByRole('region', { name: 'Voice 1' });
    const t = within(v1);
    expect(t.getByText('$1D45')).toBeTruthy();
    expect(t.getByText('440.0 Hz')).toBeTruthy();
    expect(t.getByText('A4')).toBeTruthy();
    expect(t.getByText('gate on')).toBeTruthy();
    expect(t.getByText('sustain')).toBeTruthy();
    expect(t.getByTitle('triangle').className).toBe('on');
    expect(t.getByTitle('sawtooth').className).toBe('');
    expect(v1.textContent).toContain('A0');
    expect(v1.textContent).toContain('S15');
    expect(v1.textContent).toContain('R4');
    expect(v1.textContent).toContain('gate on 2 frames ago, $0830');
    expect(t.getByRole('img').getAttribute('aria-label')).toBe(
      'Envelope of voice 1: sustain, level 255 of 255',
    );
    const v2 = screen.getByRole('region', { name: 'Voice 2' });
    expect(within(v2).getByText('gate off')).toBeTruthy();
    expect(within(v2).getByText('silent')).toBeTruthy();
    expect(screen.getByTestId('volume').textContent).toBe('15');
  });

  it('lists the recent writes, newest first, with where and what', async () => {
    const { client } = fakeClient();
    render(<SidTool client={client} status={status()} running labels={{}} debug={null} />);
    const log = await screen.findByLabelText('Recent writes to the SID');
    const rows = within(log).getAllByRole('row');
    expect(rows.map((r) => r.textContent)).toEqual([
      '2 frames ago' +
        'line 120' +
        '$0830' +
        '$D404' +
        'V1 control' +
        '← $11' +
        'gate on, triangle',
      '3 frames ago' + 'line 120' + '$0812' + '$D418' + 'mode/volume' + '← $0F' + 'volume 15',
    ]);
  });
});

describe('texts', () => {
  it('names the envelope phase', () => {
    const s = state();
    const v = voice(s.regs, 1);
    expect(phaseText(s, v)).toBe('sustain');
    expect(phaseText({ ...s, envelope: [200, 0, 0] }, v)).toBe('decay');
    expect(phaseText({ ...s, phase: ['release', 'off', 'off'] }, v)).toBe('release');
    expect(phaseText({ ...s, phase: ['attack', 'off', 'off'] }, v)).toBe('attack');
    expect(phaseText({ ...s, phase: ['off', 'off', 'off'] }, v)).toBe('silent');
  });

  it('says how long ago', () => {
    expect(agoText(NOW, NOW - 10)).toBe('this frame');
    expect(agoText(NOW, NOW - CYCLES_PER_FRAME)).toBe('1 frame ago');
    expect(agoText(NOW * 10, NOW * 10 - 985248 * 6)).toBe('6.0 s ago');
  });
});
