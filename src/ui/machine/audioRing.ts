// The sample buffer of the audio worklet (T-077), pure so that it is tested in Node.
//
// The worker sends the emulator's samples in small blocks whenever it has run a few frames. They
// arrive with jitter, at the core's rate (coreSampleRate: 44156.6 Hz for 44100 asked) measured in
// emulated time, which the worker paces by performance.now(); the audio hardware plays at its own
// clock. So the ring:
// - starts playing only when `targetMs` of samples are buffered, and starts again that way after
//   it ran dry (the machine paused, stepped, ran at another speed, or the worker fell behind);
// - when it runs dry it fades out to exactly 0 within about 10 ms, so a pause is silence, never a
//   click or a stuck level;
// - reads at inRate / outRate samples per output sample (linear interpolation), nudged by at most
//   ±0.5% so that the smoothed fill level stays at the target; that absorbs the drift between the
//   two clocks without dropping samples;
// - drops the oldest samples only if more than `maxMs` pile up (the tab was in the background);
// - fades in over about 5 ms when it starts playing, and removes the constant offset the emulated
//   SID's output has (a first-order high-pass at about 10 Hz), so starting and stopping do not
//   jump.

export interface RingOptions {
  /** Rate of the samples pushed (the core's real rate). */
  inRate: number;
  /** Rate of the output (the AudioContext's). */
  outRate: number;
  /** Buffered before playing starts. Default 60 ms. */
  targetMs?: number;
  /** More than this is dropped down to the target. Default 250 ms. */
  maxMs?: number;
}

export interface RingStats {
  /** Samples pushed in all. */
  received: number;
  /** Times it ran dry while playing. */
  underruns: number;
  /** Samples dropped because too many piled up. */
  dropped: number;
  /** Buffered samples now (input rate). */
  fill: number;
  playing: boolean;
  /** Largest absolute output sample since the last call of takePeak(). */
  peak: number;
}

const MAX_NUDGE = 0.005;

export class SampleRing {
  private readonly buf: Float32Array;
  private readonly mask: number;
  private write = 0; // total samples pushed
  private pos = 0; // read position, total input samples (fractional)
  private readonly step: number;
  private readonly target: number;
  private readonly max: number;
  private smoothFill = 0;
  private playing = false;
  private last = 0; // the last input sample (held while dry)
  private gain = 0; // fade in and out
  private hpIn = 0; // high-pass state: previous input and output
  private hpOut = 0;
  private readonly hpR: number;
  private stats = { received: 0, underruns: 0, dropped: 0, peak: 0 };

  constructor(o: RingOptions) {
    this.step = o.inRate / o.outRate;
    this.target = Math.round(((o.targetMs ?? 60) / 1000) * o.inRate);
    this.max = Math.round(((o.maxMs ?? 250) / 1000) * o.inRate);
    let size = 1;
    while (size < this.max * 2 + 1024) size *= 2;
    this.buf = new Float32Array(size);
    this.mask = size - 1;
    this.hpR = 1 - (2 * Math.PI * 10) / o.outRate;
  }

  get fill(): number {
    return this.write - this.pos;
  }

  push(samples: Float32Array): void {
    for (let i = 0; i < samples.length; i++) this.buf[(this.write + i) & this.mask] = samples[i]!;
    this.write += samples.length;
    this.stats.received += samples.length;
    if (this.fill > this.max) {
      const skip = Math.floor(this.fill - this.target);
      this.pos += skip;
      this.stats.dropped += skip;
    }
  }

  /** Fill `out` with the next output samples. */
  pull(out: Float32Array): void {
    if (!this.playing && this.fill >= this.target) {
      this.playing = true;
      this.smoothFill = this.fill;
      this.gain = 0;
    }
    let step = this.step;
    if (this.playing) {
      // one nudge per block: the smoothed fill against the target (time constant ~0.5 s of blocks)
      this.smoothFill += (this.fill - this.smoothFill) * 0.01;
      const err = (this.smoothFill - this.target) / this.target;
      step *= 1 + Math.max(-MAX_NUDGE, Math.min(MAX_NUDGE, err * 0.01));
    }
    for (let i = 0; i < out.length; i++) {
      if (this.playing) {
        const p = Math.floor(this.pos);
        if (p + 1 >= this.write) {
          this.playing = false;
          this.stats.underruns++;
        } else {
          const f = this.pos - p;
          const a = this.buf[p & this.mask]!;
          const b = this.buf[(p + 1) & this.mask]!;
          this.last = a + (b - a) * f;
          this.pos += step;
        }
      }
      // the high-pass; while dry its input holds the last sample, so it adds no step of its own
      const y = this.last - this.hpIn + this.hpR * this.hpOut;
      this.hpIn = this.last;
      this.hpOut = y;
      // fade in over 5 ms when playing, out to exactly 0 within about 10 ms when dry
      if (this.playing) this.gain = Math.min(1, this.gain + 1 / 220);
      else this.gain = this.gain < 1e-4 ? 0 : this.gain * 0.97;
      const v = y * this.gain;
      out[i] = v;
      this.stats.peak = Math.max(this.stats.peak, Math.abs(v));
    }
  }

  /** Stats; the peak starts again from 0. */
  takeStats(): RingStats {
    const s = { ...this.stats, fill: this.fill, playing: this.playing };
    this.stats.peak = 0;
    return s;
  }
}
