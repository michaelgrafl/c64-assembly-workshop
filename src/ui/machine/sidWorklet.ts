// The audio worklet that plays the C64's samples (T-077). It runs on the browser's audio thread;
// audio.ts loads it. Messages in: { samples: Float32Array } from the worker's audio messages.
// Messages out, about 10 times a second: RingStats (audioRing.ts), for the tests and the debug hook.
import { SampleRing } from './audioRing';

// The AudioWorkletGlobalScope's names, which TypeScript's DOM library does not declare.
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor(options?: { processorOptions?: unknown });
}
declare function registerProcessor(name: string, ctor: unknown): void;

interface Options {
  inRate: number;
}

class SidProcessor extends AudioWorkletProcessor {
  private readonly ring: SampleRing;
  private blocks = 0;

  constructor(options: { processorOptions?: Options }) {
    super(options);
    const inRate = options.processorOptions?.inRate ?? sampleRate;
    this.ring = new SampleRing({ inRate, outRate: sampleRate });
    this.port.onmessage = (e: MessageEvent<{ samples?: Float32Array }>) => {
      if (e.data.samples) this.ring.push(e.data.samples);
    };
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    if (out?.[0]) {
      this.ring.pull(out[0]);
      for (let c = 1; c < out.length; c++) out[c]!.set(out[0]);
    }
    // 128 frames a block: about every 100 ms at 44.1 kHz
    if (++this.blocks % 34 === 0) this.port.postMessage(this.ring.takeStats());
    return true;
  }
}

registerProcessor('c64-sid', SidProcessor);
