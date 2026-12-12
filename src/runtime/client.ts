// MachineClient: the async face of a machine that lives behind a port (normally a web worker).
// The UI and, later, the check engine drive the machine through it.

import type {
  Command,
  CommandOf,
  HostMessage,
  InitOptions,
  MachineStatus,
  Op,
  Port,
  ResultOf,
} from './protocol';

export interface FrameImage {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  /** Paused only: the picture as the VIC-II has drawn it so far (FrameMessage in protocol.ts). */
  beam?: Uint8ClampedArray;
}

type Listener<T> = (value: T) => void;

/** Typed-array arguments worth transferring instead of copying. */
function transferables(command: Command): Transferable[] {
  const out: Transferable[] = [];
  for (const v of Object.values(command)) {
    if (v instanceof Uint8Array && v.buffer instanceof ArrayBuffer) out.push(v.buffer);
  }
  return out;
}

export class MachineClient {
  private nextId = 1;
  private readonly pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();
  private readonly statusListeners = new Set<Listener<MachineStatus>>();
  private readonly frameListeners = new Set<Listener<FrameImage>>();
  private readonly audioListeners = new Set<Listener<Float32Array>>();
  private readonly port: Port;
  /** The most recent status and frame, for late subscribers. */
  lastStatus: MachineStatus | null = null;
  lastFrame: FrameImage | null = null;

  constructor(port: Port) {
    this.port = port;
    port.addEventListener('message', (e: MessageEvent) => this.receive(e.data as HostMessage));
  }

  /**
   * Send one command. Typed arrays in the arguments are transferred (the caller loses them):
   * pass a copy if you still need it.
   */
  call<K extends Op>(command: CommandOf<K>): Promise<ResultOf<K>> {
    const id = this.nextId++;
    return new Promise<ResultOf<K>>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      const cmd = command as unknown as Command;
      this.port.postMessage({ id, command: cmd }, transferables(cmd));
    });
  }

  init(options: InitOptions) {
    return this.call<'init'>({ op: 'init', ...options });
  }
  run() {
    return this.call<'run'>({ op: 'run' });
  }
  pause() {
    return this.call<'pause'>({ op: 'pause' });
  }
  step() {
    return this.call<'step'>({ op: 'step' });
  }
  stepFrame() {
    return this.call<'stepFrame'>({ op: 'stepFrame' });
  }
  reset() {
    return this.call<'reset'>({ op: 'reset' });
  }
  read(addr: number, length: number) {
    return this.call<'read'>({ op: 'read', addr, length });
  }

  onStatus(listener: Listener<MachineStatus>): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }
  onFrame(listener: Listener<FrameImage>): () => void {
    this.frameListeners.add(listener);
    return () => this.frameListeners.delete(listener);
  }
  onAudio(listener: Listener<Float32Array>): () => void {
    this.audioListeners.add(listener);
    return () => this.audioListeners.delete(listener);
  }

  private receive(msg: HostMessage): void {
    switch (msg.type) {
      case 'result': {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.ok) p.resolve(msg.value);
        else p.reject(new Error(msg.error));
        return;
      }
      case 'status':
        this.lastStatus = msg.status;
        for (const l of this.statusListeners) l(msg.status);
        return;
      case 'frame': {
        const frame: FrameImage = { width: msg.width, height: msg.height, rgba: msg.rgba };
        if (msg.beam) frame.beam = msg.beam;
        this.lastFrame = frame;
        for (const l of this.frameListeners) l(frame);
        return;
      }
      case 'audio':
        for (const l of this.audioListeners) l(msg.samples);
        return;
    }
  }
}

/** Start a machine in a new web worker (browser only). */
export function createWorkerClient(): { client: MachineClient; worker: Worker } {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return { client: new MachineClient(worker as unknown as Port), worker };
}
