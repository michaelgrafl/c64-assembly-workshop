// MachineHost pacing with a fake clock and a real Machine.
import { beforeAll, describe, expect, it } from 'vitest';
import { createMachine, type Machine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { MachineHost, PAL_FPS } from './host';
import type { HostMessage, MachineStatus } from './protocol';

let machine: Machine;
beforeAll(async () => {
  machine = await createMachine(await loadRoms());
});

function setup() {
  let time = 0;
  const statuses: MachineStatus[] = [];
  let frames = 0;
  const host = new MachineHost(
    machine,
    (m: HostMessage) => {
      if (m.type === 'status') statuses.push(m.status);
      if (m.type === 'frame') frames++;
    },
    () => time,
  );
  host.init();
  const advance = (ms: number, step = 5) => {
    for (let t = 0; t < ms; t += step) {
      time += step;
      host.tick();
    }
  };
  return { host, statuses, advance, framesEmitted: () => frames };
}

describe('MachineHost pacing', () => {
  it('runs 50.12 frames per emulated second and reports the rate', () => {
    const { statuses, advance } = setup();
    advance(1200);
    const last = statuses.at(-1)!;
    expect(last.running).toBe(true);
    expect(Math.abs(last.frames - 1.2 * PAL_FPS)).toBeLessThanOrEqual(1);
    expect(last.fps).toBeCloseTo(PAL_FPS, 0);
  });

  it('runs faster at a higher speed', () => {
    const { host, statuses, advance } = setup();
    host.handle({ op: 'setSpeed', speed: 2 });
    advance(500);
    expect(Math.abs(statuses.at(-1)!.frames - PAL_FPS)).toBeLessThanOrEqual(1);
  });

  it('does not run while paused, and pauses at an instruction boundary', () => {
    const { host, statuses, advance } = setup();
    advance(100);
    host.handle({ op: 'pause' });
    const paused = statuses.at(-1)!;
    expect(paused.running).toBe(false);
    expect(paused.stop).toBe('pause');
    expect(paused.cpu.atBoundary).toBe(true);
    advance(500);
    expect(statuses.at(-1)!.cpu).toEqual(paused.cpu);
  });
});

describe('MachineHost keyboard', () => {
  it('holds keys through keyDown / keyUp / releaseKeys', () => {
    const { host } = setup();
    host.handle({ op: 'keyDown', key: 'A' });
    host.handle({ op: 'keyDown', key: 'SHIFT_LEFT' });
    expect(machine.heldKeys()).toEqual(['A', 'SHIFT_LEFT']);
    machine.runFrames(2);
    host.handle({ op: 'keyUp', key: 'A' });
    expect(machine.heldKeys()).toEqual(['SHIFT_LEFT']);
    host.handle({ op: 'releaseKeys' });
    expect(machine.heldKeys()).toEqual([]);
  });
});
