// Plays the emulator's audio (T-077). Sound is off until the learner switches it on with the Sound
// control in the C64 pane's header; the choice and the volume are remembered (localStorage
// `workbench.sound`). Browsers start an AudioContext only after a user gesture, so with sound
// remembered as on, it starts at the first click or key press of the page.
//
// The samples go from the worker's audio messages to an AudioWorklet (sidWorklet.ts) that buffers
// them, resamples from the core's real rate (coreSampleRate) and fades to silence when none
// arrive (paused, stepping, another speed). Where AudioWorklet is missing (a page served over plain
// http from another host: worklets need a secure context) the samples are scheduled as buffer
// sources, as before T-077.

import { coreSampleRate } from '../../emulator';
import type { RingStats } from './audioRing';

export const SAMPLE_RATE = 44100;
const STORAGE_KEY = 'workbench.sound';
/** Output gain at volume 1: one voice at full envelope and volume 15 peaks near 0.25 after the worklet. */
const MAX_GAIN = 1.5;

export interface SoundState {
  /** The learner's choice. */
  on: boolean;
  /** 0-1. */
  volume: number;
  /** The AudioContext is running (false until a gesture started it, or when the browser has no audio). */
  playing: boolean;
  /** Why there is no sound, when the browser refused. */
  error: string | null;
}

function load(): { on: boolean; volume: number } {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as {
      on?: unknown;
      volume?: unknown;
    } | null;
    const volume = typeof v?.volume === 'number' ? Math.max(0, Math.min(1, v.volume)) : 0.7;
    return { on: v?.on === true, volume };
  } catch {
    return { on: false, volume: 0.7 };
  }
}

export class AudioOut {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private node: AudioWorkletNode | null = null;
  /** No worklet (missing or failed to load): play() schedules buffer sources. */
  private fallback = false;
  private nextTime = 0; // fallback scheduling
  private state: SoundState;
  private readonly listeners = new Set<() => void>();
  /** The worklet's latest statistics (tests and the debug hook). */
  stats: RingStats | null = null;
  /** Told whether samples are wanted (the worker sends audio messages only then). */
  onWant: ((want: boolean) => void) | null = null;

  constructor() {
    const s = typeof localStorage === 'undefined' ? { on: false, volume: 0.7 } : load();
    this.state = { ...s, playing: false, error: null };
  }

  get snapshot(): SoundState {
    return this.state;
  }

  /** True while samples should be sent: sound on and the context running. */
  get wanted(): boolean {
    return this.state.on && this.state.playing;
  }

  subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  private set(next: Partial<SoundState>): void {
    const was = this.wanted;
    this.state = { ...this.state, ...next };
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ on: this.state.on, volume: this.state.volume }),
      );
    } catch {
      // private mode: the choice is not remembered
    }
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(this.state.volume * MAX_GAIN, this.ctx.currentTime, 0.02);
    }
    if (this.wanted !== was) this.onWant?.(this.wanted);
    for (const l of this.listeners) l();
  }

  /** Switch sound on or off. Call from a click: switching on starts the AudioContext. */
  setOn(on: boolean): void {
    this.set({ on });
    if (on) this.unlock();
    else if (this.ctx?.state === 'running') {
      void this.ctx.suspend().then(() => this.set({ playing: false }));
    }
  }

  setVolume(volume: number): void {
    this.set({ volume: Math.max(0, Math.min(1, volume)) });
  }

  /** Call from any user gesture: starts the sound if the learner has it on. Safe to call often. */
  unlock(): void {
    if (!this.state.on || typeof AudioContext === 'undefined') return;
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
        this.gain = this.ctx.createGain();
        this.gain.gain.value = this.state.volume * MAX_GAIN;
        this.gain.connect(this.ctx.destination);
        this.ctx.onstatechange = () => this.set({ playing: this.ctx?.state === 'running' });
        void this.startWorklet(this.ctx);
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    } catch (e) {
      this.ctx = null;
      this.set({ error: `This browser gave no sound: ${(e as Error).message}` });
    }
  }

  private async startWorklet(ctx: AudioContext): Promise<void> {
    if (!ctx.audioWorklet) {
      this.fallback = true;
      return;
    }
    try {
      const { default: url } = await import('./sidWorklet.ts?worker&url');
      await ctx.audioWorklet.addModule(url);
      const node = new AudioWorkletNode(ctx, 'c64-sid', {
        numberOfInputs: 0,
        outputChannelCount: [1],
        processorOptions: { inRate: coreSampleRate(SAMPLE_RATE) },
      });
      node.port.onmessage = (e: MessageEvent<RingStats>) => {
        this.stats = e.data;
      };
      node.connect(this.gain!);
      this.node = node;
    } catch {
      this.fallback = true;
    }
  }

  play(samples: Float32Array): void {
    const ctx = this.ctx;
    if (!ctx || !this.gain || ctx.state !== 'running' || samples.length === 0 || !this.state.on) {
      return;
    }
    if (this.node) {
      this.node.port.postMessage({ samples }, [samples.buffer]);
      return;
    }
    if (!this.fallback) return; // the worklet is still loading
    // Fallback: schedule each block as a buffer source, 50 ms ahead, dropping beyond 250 ms.
    const now = ctx.currentTime;
    if (this.nextTime < now + 0.025) this.nextTime = now + 0.05;
    if (this.nextTime > now + 0.25) return;
    const rate = coreSampleRate(SAMPLE_RATE);
    const buffer = ctx.createBuffer(1, samples.length, rate);
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.gain);
    src.start(this.nextTime);
    this.nextTime += buffer.duration;
  }

  /** For the browser smoke test: the context's state and the worklet's statistics. */
  debug(): { context: string | null; worklet: boolean; stats: RingStats | null } {
    return { context: this.ctx?.state ?? null, worklet: !!this.node, stats: this.stats };
  }
}
