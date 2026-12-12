// T-077: the audio worklet's buffer, driven by a simulated clock: samples arrive in jittery blocks
// as the worker sends them, the audio thread pulls blocks of 128.
import { describe, expect, it } from 'vitest';
import { coreSampleRate } from '../../emulator';
import { measurePitch, peak } from '../../emulator/audioAnalysis';
import { SampleRing } from './audioRing';

const IN = coreSampleRate(44100);
const OUT = 44100;

/** Rising zero crossings of a signal, interpolated. */
function crossings(s: Float32Array): number[] {
  const t: number[] = [];
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1]!;
    const b = s[i]!;
    if (a < 0 && b >= 0) t.push(i - 1 + a / (a - b));
  }
  return t;
}

/**
 * Run `seconds` of simulated time. The worker sends whatever it produced every 3-9 ms (its ticks),
 * its clock `drift` faster than the audio clock; `gap` is a [from, to] range in seconds in which
 * nothing is sent (paused). Returns the output.
 */
function simulate(
  ring: SampleRing,
  seconds: number,
  o: { hz?: number; drift?: number; gap?: [number, number]; seed?: number } = {},
) {
  const hz = o.hz ?? 440;
  let seed = o.seed ?? 1;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const out = new Float32Array(Math.floor(seconds * OUT));
  let produced = 0; // input samples generated
  let pulled = 0; // output samples
  let nextSend = 0;
  for (let t = 0; t < seconds; t += 0.0005) {
    if (t >= nextSend) {
      const due = Math.floor(t * (1 + (o.drift ?? 0)) * IN);
      const paused = o.gap && t >= o.gap[0] && t < o.gap[1];
      if (due > produced) {
        const block = new Float32Array(due - produced);
        for (let i = 0; i < block.length; i++) {
          // a unipolar tone with an offset, like the SID's output
          block[i] = 0.1 + 0.1 * Math.sin((2 * Math.PI * hz * (produced + i)) / IN);
        }
        if (!paused) ring.push(block);
        produced = due;
      }
      nextSend = t + 0.003 + rand() * 0.006;
    }
    while (pulled + 128 <= t * OUT && pulled + 128 <= out.length) {
      ring.pull(out.subarray(pulled, pulled + 128));
      pulled += 128;
    }
  }
  return out.subarray(0, pulled);
}

describe('SampleRing', () => {
  it('plays a steady stream without underruns, drops, gaps or repeats, at the right pitch', () => {
    const ring = new SampleRing({ inRate: IN, outRate: OUT });
    const out = simulate(ring, 5);
    const s = ring.takeStats();
    expect(s.underruns).toBe(0);
    expect(s.dropped).toBe(0);
    // skip the start (60 ms prebuffer, 5 ms fade-in, the high-pass settling)
    const steady = out.subarray(OUT / 2);
    expect(Math.abs(measurePitch(steady, OUT)! / 440 - 1)).toBeLessThan(0.001);
    // a gap or a repeated block would make one period much longer or shorter than the others
    const t = crossings(steady);
    const period = OUT / 440;
    for (let i = 1; i < t.length; i++)
      expect(Math.abs(t[i]! - t[i - 1]! - period)).toBeLessThan(0.5);
  });

  it('follows a worker clock 0.3% fast or slow without dropping or running dry', () => {
    for (const drift of [0.003, -0.003]) {
      const ring = new SampleRing({ inRate: IN, outRate: OUT });
      const out = simulate(ring, 30, { drift });
      const s = ring.takeStats();
      expect(s.underruns).toBe(0);
      expect(s.dropped).toBe(0);
      const steady = out.subarray(out.length - OUT * 2);
      // the pitch moves with the worker's clock (that is emulated time running fast), not more
      expect(Math.abs(measurePitch(steady, OUT)! / (440 * (1 + drift)) - 1)).toBeLessThan(0.002);
      const t = crossings(steady);
      for (let i = 1; i < t.length; i++) {
        expect(Math.abs(t[i]! - t[i - 1]! - OUT / 440 / (1 + drift))).toBeLessThan(0.5);
      }
    }
  });

  it('a pause is silence within 30 ms, not a stuck tone, and it plays again after', () => {
    const ring = new SampleRing({ inRate: IN, outRate: OUT });
    const out = simulate(ring, 2, { gap: [0.5, 1.2] });
    const s = ring.takeStats();
    expect(s.underruns).toBe(1);
    const at = (sec: number) => Math.floor(sec * OUT);
    expect(peak(out.subarray(at(0.3), at(0.5)))).toBeGreaterThan(0.05);
    // the ring held about 60 ms when the samples stopped; 30 ms after it ran dry it is silent
    expect(peak(out.subarray(at(0.6), at(1.2)))).toBeLessThan(0.002);
    expect(peak(out.subarray(at(0.8), at(1.2)))).toBe(0);
    expect(peak(out.subarray(at(1.5), at(2)))).toBeGreaterThan(0.05);
  });

  it('nothing ever pushed is silence', () => {
    const ring = new SampleRing({ inRate: IN, outRate: OUT });
    const out = new Float32Array(1024);
    ring.pull(out);
    expect(peak(out)).toBe(0);
  });

  it('starting and stopping do not jump: the largest step between samples stays small', () => {
    const ring = new SampleRing({ inRate: IN, outRate: OUT });
    const out = simulate(ring, 2, { gap: [0.5, 1.2], hz: 50 });
    let jump = 0;
    for (let i = 1; i < out.length; i++) jump = Math.max(jump, Math.abs(out[i]! - out[i - 1]!));
    // the tone itself moves at most 0.1 * 2π * 50 / 44100 per sample; the 0.1 offset must never jump in
    expect(jump).toBeLessThan(0.01);
  });

  it('drops what piles up beyond 250 ms (a tab in the background), down to the target', () => {
    const ring = new SampleRing({ inRate: IN, outRate: OUT });
    ring.push(new Float32Array(IN)); // one second at once
    const s = ring.takeStats();
    expect(s.dropped).toBeGreaterThan(IN * 0.9);
    expect(s.fill).toBeLessThanOrEqual(Math.round(0.25 * IN));
  });
});
