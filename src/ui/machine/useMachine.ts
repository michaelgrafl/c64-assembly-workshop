// One C64 for the whole app, in a web worker, shared by every component that asks for it.
import { useEffect, useSyncExternalStore } from 'react';
import { createWorkerClient, MachineClient } from '../../runtime/client';
import type { MachineStatus } from '../../runtime/protocol';
import { AudioOut, SAMPLE_RATE } from './audio';
import { throttleStatuses } from './statusThrottle';

export interface MachineState {
  client: MachineClient | null;
  /** Booting until init resolves. */
  phase: 'booting' | 'ready' | 'failed';
  error: string | null;
  status: MachineStatus | null;
}

let state: MachineState = { client: null, phase: 'booting', error: null, status: null };
const listeners = new Set<() => void>();
const set = (next: Partial<MachineState>) => {
  state = { ...state, ...next };
  for (const l of listeners) l();
};

export const audioOut = new AudioOut();
let started = false;

function start(): void {
  if (started) return;
  started = true;
  if (typeof Worker === 'undefined') {
    set({ phase: 'failed', error: 'This browser cannot run web workers, which the C64 needs.' });
    return;
  }
  const { client } = createWorkerClient();
  set({ client });
  client.onStatus(throttleStatuses((status) => set({ status })));
  client.onAudio((samples) => audioOut.play(samples));
  const romBase = new URL('roms/', document.baseURI).href;
  client
    .init({ romBase, sampleRate: SAMPLE_RATE })
    .then(() => {
      set({ phase: 'ready' });
      // Debug and test hook (the browser smoke test uses it): the client of the running C64.
      (globalThis as { __c64?: MachineClient }).__c64 = client;
      return client.call({ op: 'setAudio', enabled: true });
    })
    .catch((e: Error) => set({ phase: 'failed', error: e.message }));
  // Audio may only start after a user gesture.
  const unlock = () => audioOut.unlock();
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The shared machine. Starts the worker on first use. */
export function useMachine(): MachineState {
  useEffect(start, []);
  return useSyncExternalStore(subscribe, () => state);
}
