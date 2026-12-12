// Plays the emulator's audio. Browsers only start an AudioContext after a user gesture, so the
// context is created on the first click or key press (unlock) and nothing plays before that.

export const SAMPLE_RATE = 44100;
/** Latency budget: chunks that would start later than this are dropped to catch up. */
const MAX_AHEAD_S = 0.25;
const LEAD_S = 0.05;

export class AudioOut {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private nextTime = 0;

  get unlocked(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Call from a user gesture handler. Safe to call repeatedly. */
  unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
        this.gain = this.ctx.createGain();
        this.gain.gain.value = 0.5;
        this.gain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null; // no audio on this device; the app works without it
    }
  }

  play(samples: Float32Array): void {
    const ctx = this.ctx;
    if (!ctx || !this.gain || ctx.state !== 'running' || samples.length === 0) return;
    const now = ctx.currentTime;
    if (this.nextTime < now + LEAD_S / 2) this.nextTime = now + LEAD_S;
    if (this.nextTime > now + MAX_AHEAD_S) return;
    const buffer = ctx.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.gain);
    src.start(this.nextTime);
    this.nextTime += buffer.duration;
  }
}
