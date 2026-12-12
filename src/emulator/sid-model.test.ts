// T-077: the SID view's arithmetic against its references (see sid.ts).
import { describe, expect, it } from 'vitest';
import {
  ATTACK_MS,
  DECAY_MS,
  PAL_CLOCK,
  describeWrite,
  envelopePoints,
  filter,
  formatMs,
  freqHz,
  freqValue,
  nearestNote,
  palMs,
  registerName,
  voice,
} from './sid';

describe('frequency ([DS]: Fout = Fn × Fclk / 16777216, Fclk = 985 248 Hz on PAL)', () => {
  it('uses the PAL clock', () => {
    expect(PAL_CLOCK).toBe(985248);
  });

  it('one step of the frequency value is 0.0587 Hz on PAL', () => {
    expect(freqHz(1)).toBeCloseTo(985248 / 16777216, 12);
    expect(freqHz(1)).toBeCloseTo(0.058725, 6);
  });

  it('worked values: $1D45 is 440.03 Hz, $FFFF is the top at 3848.6 Hz', () => {
    expect(freqHz(0x1d45)).toBeCloseTo(440.03, 2);
    expect(freqHz(0xffff)).toBeCloseTo(3848.57, 2);
    expect(freqHz(0)).toBe(0);
  });

  it('freqValue is the inverse, rounded, and clamped to 16 bits', () => {
    expect(freqValue(440)).toBe(0x1d45);
    expect(freqValue(261.63)).toBe(4455);
    for (const v of [1, 100, 4455, 0x1d45, 40000, 0xffff]) expect(freqValue(freqHz(v))).toBe(v);
    expect(freqValue(5000)).toBe(0xffff);
    expect(freqValue(-1)).toBe(0);
  });

  it('on another clock (the data sheet’s 1.0 MHz) the same formula applies', () => {
    expect(freqHz(0x1d45, 1e6)).toBeCloseTo((0x1d45 * 1e6) / 16777216, 9);
  });
});

describe('note names (A4 = 440 Hz, equal temperament)', () => {
  it.each([
    [440, 'A4', 0],
    [261.63, 'C4', 0],
    [466.16, 'A#4', 0],
    [130.81, 'C3', 0],
    [27.5, 'A0', 0],
    [4186.0, 'C8', 0],
    [452, 'A4', 47],
    [428, 'A4', -48],
  ])('%f Hz is %s, %i cents off', (hz, name, cents) => {
    expect(nearestNote(hz)).toEqual({ name, cents });
  });

  it('no note for 0 Hz', () => {
    expect(nearestNote(0)).toBeNull();
  });
});

describe('envelope times ([DS] Table 2)', () => {
  it('has the data sheet’s 16 attack and 16 decay/release times', () => {
    expect(ATTACK_MS).toHaveLength(16);
    expect(DECAY_MS).toHaveLength(16);
    expect(ATTACK_MS[0]).toBe(2);
    expect(ATTACK_MS[15]).toBe(8000);
    expect(DECAY_MS[0]).toBe(6);
    expect(DECAY_MS[15]).toBe(24000);
    // decay and release are three times the attack time for the first 15 values
    for (let i = 0; i < 15; i++) expect(DECAY_MS[i]).toBe(ATTACK_MS[i]! * 3);
  });

  it('scales by 1 MHz / Ø2 on PAL: 1.5% longer', () => {
    expect(palMs(1000)).toBeCloseTo(1014.97, 2);
  });

  it('formats times', () => {
    expect(formatMs(2.03)).toBe('2 ms');
    expect(formatMs(6.09)).toBe('6.1 ms');
    expect(formatMs(253.8)).toBe('254 ms');
    expect(formatMs(1522)).toBe('1.5 s');
    expect(formatMs(24359)).toBe('24 s');
  });

  it('draws attack, decay to sustain, the hold, and release', () => {
    const e = envelopePoints({ attack: 2, decay: 4, sustain: 10, release: 8 }, 100);
    expect(e.attackMs).toBeCloseTo(palMs(16), 6);
    expect(e.decayMs).toBeCloseTo(palMs(114) * (5 / 15), 6);
    expect(e.releaseMs).toBeCloseTo(palMs(300) * (10 / 15), 6);
    expect(e.points.map((p) => p[1])).toEqual([0, 1, 10 / 15, 10 / 15, 0]);
    expect(e.points[3]![0] - e.points[2]![0]).toBe(100);
  });
});

describe('registers ([MAP] 54272-54296)', () => {
  const regs = new Uint8Array(25);
  // voice 2: $1D45, pulse width $0800, sawtooth + pulse + ring + gate, A=1 D=2 S=12 R=9
  regs.set([0x45, 0x1d, 0x00, 0x08, 0x65, 0x12, 0xc9], 7);
  regs.set([0x05, 0x80, 0xf3, 0x9f], 21);

  it('decodes a voice', () => {
    const v = voice(regs, 2);
    expect(v).toMatchObject({
      n: 2,
      freq: 0x1d45,
      pulseWidth: 0x800,
      gate: true,
      sync: false,
      ring: true,
      test: false,
      waves: ['sawtooth', 'pulse'],
      attack: 1,
      decay: 2,
      sustain: 12,
      release: 9,
      partner: 1,
    });
    expect(v.note?.name).toBe('A4');
    expect(v.duty).toBeCloseTo(50, 0); // [DS]: PWout = PWn / 40.95 %
  });

  it('voice 1 syncs to voice 3, 2 to 1, 3 to 2', () => {
    expect([1, 2, 3].map((n) => voice(regs, n).partner)).toEqual([3, 1, 2]);
  });

  it('decodes the filter and volume', () => {
    expect(filter(regs)).toEqual({
      cutoff: (0x80 << 3) | 5,
      resonance: 15,
      voices: [1, 2],
      ext: false,
      modes: ['low-pass'],
      voice3Off: true,
      volume: 15,
    });
  });

  it('names registers and explains writes for the log', () => {
    expect(registerName(0)).toBe('V1 freq lo');
    expect(registerName(11)).toBe('V2 control');
    expect(registerName(20)).toBe('V3 sustain/release');
    expect(registerName(24)).toBe('mode/volume');
    expect(registerName(24 + 32)).toBe('mode/volume');
    expect(describeWrite(4, 0x11)).toBe('gate on, triangle');
    expect(describeWrite(18, 0x40)).toBe('gate off, pulse');
    expect(describeWrite(4, 0x23)).toBe('gate on, sawtooth, sync');
    expect(describeWrite(5, 0x09)).toBe('attack 0, decay 9');
    expect(describeWrite(24, 0x1f)).toBe('volume 15');
    expect(describeWrite(27, 0)).toBe('read-only: no effect');
  });
});
