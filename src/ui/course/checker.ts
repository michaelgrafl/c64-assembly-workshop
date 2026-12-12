// The UI side of the check machine: a second web worker (checkWorker.ts, ADR-0012) that runs a
// lesson's checks on its own C64 and answers with a CheckResponse.
import type { CheckRequest, CheckResponse } from '../../course';

export type CheckerRequest =
  | { id: number; type: 'init'; romBase: string }
  | { id: number; type: 'check'; request: CheckRequest };

export type CheckerReply =
  { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string };

export class Checker {
  private nextId = 1;
  private readonly pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();
  private readonly worker: Worker;
  /** Resolves when the check machine has booted. */
  readonly ready: Promise<{ bootMs: number }>;

  constructor(romBase: string) {
    this.worker = new Worker(new URL('./checkWorker.ts', import.meta.url), { type: 'module' });
    this.worker.addEventListener('message', (e: MessageEvent<CheckerReply>) => {
      const p = this.pending.get(e.data.id);
      if (!p) return;
      this.pending.delete(e.data.id);
      if (e.data.ok) p.resolve(e.data.value);
      else p.reject(new Error(e.data.error));
    });
    this.worker.addEventListener('error', (e) => {
      for (const p of this.pending.values())
        p.reject(new Error(e.message || 'the check worker failed'));
      this.pending.clear();
    });
    this.ready = this.send({ type: 'init', romBase }) as Promise<{ bootMs: number }>;
  }

  private send(
    msg: { type: 'init'; romBase: string } | { type: 'check'; request: CheckRequest },
  ): Promise<unknown> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...msg, id });
    });
  }

  /** Run the checks (and, if asked, measure the predictions) of one exercise. */
  check(request: CheckRequest): Promise<CheckResponse> {
    return this.send({ type: 'check', request }) as Promise<CheckResponse>;
  }
}

let shared: Checker | null = null;

/** The app's one check machine, started on first use. Null where workers are unavailable. */
export function checker(): Checker | null {
  if (typeof Worker === 'undefined') return null;
  shared ??= new Checker(new URL('roms/', document.baseURI).href);
  return shared;
}
