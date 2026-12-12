// MachineHost pacing with a fake clock and a real Machine.
import { beforeAll, describe, expect, it } from 'vitest';
import { createMachine, type Machine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { MachineHost, PAL_FPS } from './host';
import { MEM_CHANGED, MEM_WRITTEN, type HostMessage, type MachineStatus } from './protocol';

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

describe('MachineHost memory highlighting', () => {
  it('marks stores of an unchanged value as written and I/O changes without a store as changed', () => {
    const { host, statuses, advance } = setup();
    host.handle({
      op: 'watch',
      ranges: [
        { addr: 0x07e0, length: 8 },
        { addr: 0xd012, length: 1 },
      ],
    });
    // $C000: LDA #$20; STA $07E7 (already $20 after boot); RTS
    const prg = new Uint8Array([0x00, 0xc0, 0xa9, 0x20, 0x8d, 0xe7, 0x07, 0x60]);
    host.handle({ op: 'launch', prg, plan: { command: 'SYS 49152', entry: 0xc000 } });
    advance(500);
    host.handle({ op: 'pause' });
    const s = statuses.at(-1)!;
    expect(s.memory[0]!.bytes[7]).toBe(0x20);
    expect([...s.memory[0]!.changed]).toEqual([0, 0, 0, 0, 0, 0, 0, MEM_WRITTEN]);
    expect(s.memory[1]!.changed[0]).toBe(MEM_CHANGED); // the raster line moved; nobody stored to it
    // a step starts a new comparison: nothing stored yet
    host.handle({ op: 'step' });
    expect(statuses.at(-1)!.memory[0]!.changed[7]).toBe(0);
  });
});

describe('MachineHost paused picture (T-022)', () => {
  it('sends the picture of the machine as it is now and the beam picture, without changing it', () => {
    const msgs: HostMessage[] = [];
    let time = 0;
    const host = new MachineHost(
      machine,
      (m) => msgs.push(m),
      () => time,
    );
    host.init();
    for (let i = 0; i < 20; i++) {
      time += 5;
      host.tick();
    }
    const running = msgs.filter((m) => m.type === 'frame').at(-1)!;
    expect(running.type === 'frame' && running.beam).toBeUndefined();
    host.handle({ op: 'pause' });
    const before = machine.snapshot();
    const written = machine.written(0, 0x10000);
    msgs.length = 0;
    host.handle({ op: 'refresh' });
    const frame = msgs.find((m) => m.type === 'frame');
    const status = msgs.find((m) => m.type === 'status');
    expect(frame?.type === 'frame' && frame.beam?.length).toBe(392 * 272 * 4);
    expect(status?.type === 'status' && status.status.raster).toEqual(machine.raster());
    expect(machine.snapshot()).toEqual(before);
    expect(machine.written(0, 0x10000)).toEqual(written);
  });
});
