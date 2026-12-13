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
      (globalThis as { __c64audio?: AudioOut }).__c64audio = audioOut;
      // The worker sends audio messages only while sound is on and playing (T-077).
      audioOut.onWant = (want) =>
        void client.call({ op: 'setAudio', enabled: want }).catch(() => {});
      return client.call({ op: 'setAudio', enabled: audioOut.wanted });
    })
    .catch((e: Error) => set({ phase: 'failed', error: e.message }));
  // Audio may only start after a user gesture (with sound remembered as on, the first one starts it).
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
