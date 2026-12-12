// T-077: the SID on the real emulator: registers read back from the chip, the write log, the
// envelope times and the pitch of the samples. References: see sid.ts ([DS]
// the 6581 data sheet, [MAP] "Mapping the Commodore 64").
import { beforeAll, describe, expect, it } from 'vitest';
import { assembleProgram } from '../checks/program';
import { bootToReady, launch, launchPlan } from '../runtime/launch';
import { ATTACK_MS, DECAY_MS, freqHz, freqValue, palMs } from './sid';
import { measurePitch } from './audioAnalysis';
import {
  CPU_HZ,
  CYCLES_PER_FRAME,
  SID_LOG_SIZE,
  coreSampleRate,
  createMachine,
  type Machine,
} from '.';
import { loadRoms } from './roms-node';

let m: Machine;
let boot: Uint8Array;
beforeAll(async () => {
  m = await createMachine(await loadRoms());
  bootToReady(m);
  boot = m.snapshot();
});

/** Launch a lesson-style program ($0810, behind the BASIC stub) and run `frames` frames. */
function run(source: string, frames = 5) {
  m.restore(boot);
  const r = assembleProgram({ 'main.asm': source }, 'main.asm', 0x0810);
  expect(r.diagnostics).toEqual([]);
  launch(m, r.prg!, launchPlan(r)!);
  m.runFrames(frames);
  return r;
}

/** One note on voice 1: volume 15, attack 0, decay 0, sustain 15, release `release`, gate on. */
const note = (freq: number, wave = 0x10, release = 0) => `* = $0810
        lda #$0f
        sta $d418       ; volume 15
        lda #$00
        sta $d405       ; attack 0, decay 0
        lda #$f${release.toString(16)}
        sta $d406       ; sustain 15, release ${release}
        lda #$${(freq & 0xff).toString(16)}
        sta $d400
        lda #$${(freq >> 8).toString(16)}
        sta $d401
        lda #$${(wave | 1).toString(16)}
        sta $d404       ; waveform and gate on
        rts
`;

/** Collect `seconds` of samples, a few frames at a time (the core keeps at most 16384). */
function samples(seconds: number): Float32Array {
  m.audio();
  const frames = Math.round(seconds * (CPU_HZ / CYCLES_PER_FRAME));
  const parts: Float32Array[] = [];
  for (let i = 0; i < frames; i += 10) {
    m.runFrames(Math.min(10, frames - i));
    parts.push(m.audio());
  }
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

describe('SID registers read back from the chip', () => {
  it('every register $D400-$D418 written by the CPU reads back as written, minus unused bits', () => {
    const values = Array.from({ length: 25 }, (_, i) => (i * 37 + 11) & 0xff);
    // ctrl values without the test bit (it resets the oscillator, harmless here) are fine either way
    const body = values.map(
      (v, i) =>
        `        lda #$${v.toString(16)}\n        sta $d4${i.toString(16).padStart(2, '0')}\n`,
    );
    run(`* = $0810\n${body.join('')}        rts\n`, 3);
    const regs = m.sid().regs;
    const unused = [3, 10, 17].map((i) => [i, 0x0f] as const);
    const mask = new Map<number, number>([...unused, [21, 0x07], [23, 0xf7]]);
    expect([...regs]).toEqual(values.map((v, i) => v & (mask.get(i) ?? 0xff)));
  });

  it('the CPU reads none of them back ([MAP]: write-only), which is why the view asks the chip', () => {
    run(note(0x1d45), 3);
    expect(m.sid().regs[1]).toBe(0x1d);
    // a read returns the last value written to any SID register for a while, then 0 (chips' bus decay)
    m.runFrames(5);
    expect(m.read(0xd401, 1)[0]).toBe(0);
  });

  it('the envelope phase and level follow the gate', () => {
    run(note(0x1d45), 3);
    const s = m.sid();
    expect(s.phase[0]).toBe('decay'); // holding at sustain 15
    expect(s.envelope[0]).toBe(255);
    m.write(0xd404, Uint8Array.of(0x10)); // gate off
    m.runFrames(1);
    expect(m.sid().phase[0]).toBe('off'); // release 0 (6 ms) is over within a frame
    expect(m.sid().envelope[0]).toBe(0);
  });
});

describe('SID write log', () => {
  it('logs nothing and costs nothing while off', () => {
    m.recordSid(false);
    run(note(0x1d45));
    expect(m.sidWriteCount()).toBeNull();
    expect(m.sidWrites()).toEqual([]);
  });

  it('logs each store with its register, value, instruction, frame and beam position', () => {
    m.restore(boot);
    m.recordSid(true);
    const r = assembleProgram({ 'main.asm': note(0x1d45) }, 'main.asm', 0x0810);
    launch(m, r.prg!, launchPlan(r)!);
    m.runFrames(5);
    const writes = m.sidWrites();
    expect(writes.map((w) => [w.reg, w.value])).toEqual([
      [0x18, 0x0f],
      [0x05, 0x00],
      [0x06, 0xf0],
      [0x00, 0x45],
      [0x01, 0x1d],
      [0x04, 0x11],
    ]);
    expect(writes.map((w) => w.serial)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(m.sidWriteCount()).toBe(6);
    // the first store is `sta $d418` at $0812, after `lda #$0f` (2 bytes)
    expect(writes[0]!.pc).toBe(0x0812);
    for (let i = 1; i < writes.length; i++) {
      expect(writes[i]!.pc).toBe(writes[i - 1]!.pc + 5);
      expect(writes[i]!.cycles).toBeGreaterThan(writes[i - 1]!.cycles);
    }
    const w = writes[5]!;
    expect(w.line).toBeGreaterThanOrEqual(0);
    expect(w.line).toBeLessThan(312);
    expect(w.cycle).toBeLessThan(63);
    expect(m.sidWrites(4).map((x) => x.serial)).toEqual([5, 6]);
    m.recordSid(false);
  });

  it('the beam position of a store is where the raster was', () => {
    m.restore(boot);
    m.recordSid(true);
    // wait for line 100, then store
    run(
      `* = $0810
wait:   lda $d012
        cmp #100
        bne wait
        sta $d418
        rts
`,
      0,
    );
    m.recordSid(true);
    m.runFrames(3);
    const w = m.sidWrites()[0]!;
    expect(w.reg).toBe(0x18);
    expect(w.value).toBe(100);
    expect(w.line).toBe(100);
    m.recordSid(false);
  });

  it('a mirror address ($D7F8) is logged as its register ([MAP]: the SID repeats every 32 bytes)', () => {
    m.restore(boot);
    m.recordSid(true);
    run(`* = $0810\n        lda #$07\n        sta $d7f8\n        rts\n`, 3);
    expect(m.sidWrites().map((w) => [w.reg, w.value])).toEqual([[0x18, 0x07]]);
    expect(m.sid().regs[24]).toBe(0x07);
    m.recordSid(false);
  });

  it('restore drops the stores later than the restored state; the newest SID_LOG_SIZE are kept', () => {
    m.restore(boot);
    m.recordSid(true);
    const r = assembleProgram(
      {
        'main.asm': `* = $0810
loop:   inc $d400       ; two stores each (read-modify-write)
        jmp loop
`,
      },
      'main.asm',
      0x0810,
    );
    launch(m, r.prg!, launchPlan(r)!);
    m.runFrames(4);
    const snap = m.snapshot();
    const at = m.sidWriteCount()!;
    expect(at).toBeGreaterThan(SID_LOG_SIZE);
    expect(m.sidWrites()).toHaveLength(SID_LOG_SIZE);
    expect(m.sidWrites().at(-1)!.serial).toBe(at);
    m.runCycles(2000); // about 440 more stores (9 cycles per loop): the ring still holds the ones before
    expect(m.sidWriteCount()!).toBeGreaterThan(at + 400);
    m.restore(snap);
    expect(m.sidWriteCount()).toBe(at);
    expect(m.sidWrites().at(-1)!.serial).toBe(at);
    // after more than the ring holds, a restore cannot keep any: the log starts again
    m.runFrames(1);
    m.restore(snap);
    expect(m.sidWriteCount()).toBe(0);
    expect(m.sidWrites()).toEqual([]);
    m.runCycles(100);
    expect(m.sidWrites()[0]!.serial).toBe(1);
    m.recordSid(false);
  });
});

describe('envelope times ([DS] Table 2, scaled to the PAL clock) in the emulator', () => {
  /** Cycles from gate on until voice 3's envelope ($D41C) first reaches `level`. */
  function attackCycles(attack: number): number {
    run(
      `* = $0810
        lda #$${(attack << 4).toString(16)}
        sta $d413       ; voice 3 attack
        lda #$f0
        sta $d414       ; sustain 15
        rts
`,
      2,
    );
    m.write(0xd412, Uint8Array.of(0x11));
    const c0 = m.cpu().cycles;
    while (m.sid().envelope[2]! < 255) m.runCycles(64);
    return m.cpu().cycles - c0;
  }

  // The data sheet rounds: attack 0 takes 255 steps of 9 cycles (2.3 ms at 1 MHz, listed as 2 ms),
  // so the tolerance is 5% or 0.35 ms, whichever is larger.
  it.each([0, 2, 5, 8, 10])('attack %i reaches full level in the datasheet time', (a) => {
    const ms = (attackCycles(a) / CPU_HZ) * 1000;
    const want = palMs(ATTACK_MS[a]!);
    expect(Math.abs(ms - want)).toBeLessThan(Math.max(want * 0.05, 0.35));
  });

  it('release 4 from full level ends in about the datasheet time (the curve is exponential: ±20%)', () => {
    run(note(0x1d45, 0x10, 4), 5);
    m.write(0xd404, Uint8Array.of(0x10));
    const c0 = m.cpu().cycles;
    while (m.sid().envelope[0]! > 0) m.runCycles(256);
    const ms = ((m.cpu().cycles - c0) / CPU_HZ) * 1000;
    expect(ms).toBeGreaterThan(palMs(DECAY_MS[4]!) * 0.8);
    expect(ms).toBeLessThan(palMs(DECAY_MS[4]!) * 1.2);
  });
});

describe('the samples ([DS]: Fout = Fn × Fclk / 16777216)', () => {
  it('the core makes coreSampleRate(44100) samples per emulated second', () => {
    expect(coreSampleRate(44100)).toBeCloseTo((985248 * 16) / 357, 6);
    run(note(0x1d45), 2);
    m.audio();
    const c0 = m.cpu().cycles;
    const n = samples(2).length;
    const seconds = (m.cpu().cycles - c0) / CPU_HZ;
    // the core hands samples over in blocks, so allow one block either way
    expect(Math.abs(n - coreSampleRate(44100) * seconds)).toBeLessThan(260);
  });

  it.each([
    ['A4', 440, 0x10],
    ['a low C (C3)', 130.81, 0x10],
    ['a high E (E6)', 1318.5, 0x20],
  ])('%s: the pitch of the samples is within 1%% of the formula', (_name, hz, wave) => {
    const value = freqValue(hz);
    run(note(value, wave), 3);
    const s = samples(1);
    const measured = measurePitch(s, coreSampleRate(44100));
    expect(measured).not.toBeNull();
    expect(Math.abs(measured! / freqHz(value) - 1)).toBeLessThan(0.01);
    // and the formula puts the value within half a step of the note wanted
    expect(Math.abs(freqHz(value) / hz - 1)).toBeLessThan(0.001);
  });

  it('after the gate is released and the release time has passed, the samples are silent', () => {
    run(note(0x1d45, 0x10, 2), 5);
    expect(Math.max(...samples(0.2).map(Math.abs))).toBeGreaterThan(0.05);
    m.write(0xd404, Uint8Array.of(0x10));
    m.runFrames(5); // release 2 is 48 ms
    const quiet = samples(0.2);
    expect(Math.max(...quiet) - Math.min(...quiet)).toBeLessThan(1e-3);
  });
});
