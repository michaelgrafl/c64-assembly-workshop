// T-077: the audio the host emits, with a fake clock: at 100% speed it is exactly the core's
// sample stream (no gap, no repeated block), at the core's rate; paused, stepping and at other
// speeds it emits nothing (the worklet then fades to silence, audioRing.test.ts). And the SID
// write log through the protocol.
import { beforeAll, describe, expect, it } from 'vitest';
import { assembleProgram } from '../checks/program';
import { CPU_HZ, coreSampleRate, createMachine, type Machine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { measurePitch } from '../emulator/audioAnalysis';
import { freqHz } from '../emulator/sid';
import { MachineHost } from './host';
import { bootToReady, launch, launchPlan } from './launch';
import type { HostMessage, MachineStatus, SidReport } from './protocol';

let machine: Machine;
let reference: Machine;
beforeAll(async () => {
  const roms = await loadRoms();
  machine = await createMachine(roms);
  reference = await createMachine(roms);
});

/** A4 ($1D45) on voice 1 with a triangle, held. */
const NOTE = `* = $0810
        lda #$0f
        sta $d418
        lda #$00
        sta $d405
        lda #$f0
        sta $d406
        lda #$45
        sta $d400
        lda #$1d
        sta $d401
        lda #$11
        sta $d404
        rts
`;
const program = assembleProgram({ 'main.asm': NOTE }, 'main.asm', 0x0810);

function setup() {
  let time = 0;
  const audio: Float32Array[] = [];
  const statuses: MachineStatus[] = [];
  const host = new MachineHost(
    machine,
    (m: HostMessage) => {
      if (m.type === 'audio') audio.push(m.samples);
      if (m.type === 'status') statuses.push(m.status);
    },
    () => time,
  );
  host.init();
  let seed = 7;
  /** Advance the clock in uneven steps of 2-9 ms, ticking after each (like the worker's timer). */
  const advance = (ms: number) => {
    const end = time + ms;
    while (time < end) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      time = Math.min(end, time + 2 + (seed % 8));
      host.tick();
    }
  };
  const take = () => {
    const n = audio.reduce((k, a) => k + a.length, 0);
    const out = new Float32Array(n);
    let o = 0;
    for (const a of audio) {
      out.set(a, o);
      o += a.length;
    }
    audio.length = 0;
    return out;
  };
  return { host, advance, take, statuses };
}

describe('the audio the host emits', () => {
  it('at 100% is the core’s stream sample for sample, at its rate and pitch', () => {
    const { host, advance, take } = setup();
    host.handle({ op: 'setAudio', enabled: true });
    host.handle({
      op: 'launch',
      prg: program.prg!,
      plan: launchPlan(program)!,
      start: { entry: 0x0810 },
    });
    const c0 = machine.cpu().cycles;
    advance(3000);
    const got = take();
    const seconds = (machine.cpu().cycles - c0) / CPU_HZ;
    expect(seconds).toBeGreaterThan(2.9);
    // the rate: what the core made in that emulated time, within one block of the core's buffer
    expect(Math.abs(got.length - coreSampleRate(44100) * seconds)).toBeLessThan(260);

    // the same program on a second machine, run frame by frame: the host's stream must be an
    // exact prefix of it (a dropped or repeated block would shift everything after it)
    bootToReady(reference);
    launch(reference, program.prg!, launchPlan(program)!);
    reference.audio();
    const ref: number[] = [];
    while (ref.length < got.length) {
      reference.runFrames(5);
      ref.push(...reference.audio());
    }
    let firstDiff = -1;
    for (let i = 0; i < got.length && firstDiff < 0; i++)
      if (got[i] !== Math.fround(ref[i]!)) firstDiff = i;
    expect(firstDiff).toBe(-1);

    const pitch = measurePitch(got.subarray(got.length / 2), coreSampleRate(44100))!;
    expect(Math.abs(pitch / freqHz(0x1d45) - 1)).toBeLessThan(0.01);
  });

  it('emits nothing paused, stepping, frame by frame, or at other speeds; again at 100%', () => {
    const { host, advance, take } = setup();
    host.handle({ op: 'setAudio', enabled: true });
    host.handle({ op: 'launch', prg: program.prg!, plan: launchPlan(program)! });
    advance(500);
    expect(take().length).toBeGreaterThan(20000);
    host.handle({ op: 'pause' });
    advance(500);
    for (let i = 0; i < 50; i++) host.handle({ op: 'step' });
    host.handle({ op: 'stepFrame' });
    advance(200);
    expect(take().length).toBe(0);
    host.handle({ op: 'run' });
    for (const speed of [0.5, 2, 4]) {
      host.handle({ op: 'setSpeed', speed });
      advance(300);
      expect(take().length).toBe(0);
    }
    host.handle({ op: 'setSpeed', speed: 1 });
    advance(500);
    const again = take();
    // the samples that piled up meanwhile are dropped: what comes is the last ~0.5 s, not a backlog
    expect(again.length).toBeGreaterThan(0.4 * 44156);
    expect(again.length).toBeLessThan(0.7 * 44156);
  });

  it('emits nothing with audio off (sound switched off in the UI)', () => {
    const { host, advance, take } = setup();
    host.handle({ op: 'setAudio', enabled: false });
    host.handle({ op: 'launch', prg: program.prg!, plan: launchPlan(program)! });
    advance(300);
    expect(take().length).toBe(0);
  });
});

describe('the SID write log through the protocol', () => {
  it('status sidSerial is null while off; recordSid and sid report the stores and the registers', () => {
    const { host, advance, statuses } = setup();
    advance(50);
    expect(statuses.at(-1)!.sidSerial).toBeNull();
    host.handle({ op: 'recordSid', on: true });
    expect(statuses.at(-1)!.sidSerial).toBe(0);
    host.handle({ op: 'launch', prg: program.prg!, plan: launchPlan(program)! });
    advance(200);
    expect(statuses.at(-1)!.sidSerial).toBe(6);
    const r = host.handle({ op: 'sid', last: 3 }) as SidReport;
    expect(r.writes.map((w) => w.reg)).toEqual([0x00, 0x01, 0x04]);
    expect(r.state.regs[4]).toBe(0x11);
    expect(r.cycles).toBe(machine.cpu().cycles);
    host.handle({ op: 'recordSid', on: false });
    expect(statuses.at(-1)!.sidSerial).toBeNull();
    expect((host.handle({ op: 'sid' }) as SidReport).writes).toEqual([]);
  });

  it('keeps the debugger’s Back history (a read-only command)', () => {
    const { host } = setup();
    host.handle({ op: 'pause' });
    host.handle({ op: 'step' });
    host.handle({ op: 'recordSid', on: true });
    host.handle({ op: 'sid' });
    expect(host.handle({ op: 'stepBack' })).toBe(true);
    host.handle({ op: 'recordSid', on: false });
  });
});
