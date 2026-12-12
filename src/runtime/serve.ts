// The worker side of the protocol: answers requests on a port with a MachineHost.
import { createMachine, type Roms } from '../emulator';
import { MachineHost } from './host';
import type { HostMessage, InitOptions, Port, Request } from './protocol';

/** How often the host checks whether frames are due. Frames run at 50 Hz regardless. */
export const TICK_MS = 4;

export interface ServeOptions {
  loadRoms: (options: InitOptions) => Promise<Roms>;
  wasm?: BufferSource | WebAssembly.Module;
}

/** Serve one machine on `port`. Returns a function that stops the timer. */
export function serve(port: Port, options: ServeOptions): () => void {
  let host: MachineHost | null = null;
  let initializing: Promise<unknown> | null = null;
  const emit = (message: HostMessage, transfer: Transferable[] = []) =>
    port.postMessage(message, transfer);
  const timer = setInterval(() => host?.tick(), TICK_MS);

  const reply = (id: number, value: unknown) => {
    const transfer =
      value instanceof Uint8Array && value.buffer instanceof ArrayBuffer ? [value.buffer] : [];
    emit({ type: 'result', id, ok: true, value }, transfer);
  };
  const fail = (id: number, e: unknown) =>
    emit({ type: 'result', id, ok: false, error: e instanceof Error ? e.message : String(e) });

  port.addEventListener('message', (event: MessageEvent) => {
    const { id, command } = event.data as Request;
    if (command.op === 'init') {
      if (initializing) return fail(id, new Error('init was already called'));
      initializing = (async () => {
        try {
          const roms = await options.loadRoms(command);
          const machine = await createMachine(roms, {
            wasm: options.wasm,
            sampleRate: command.sampleRate,
          });
          const h = new MachineHost(machine, emit);
          const result = h.init();
          host = h;
          reply(id, result);
        } catch (e) {
          initializing = null;
          fail(id, e);
        }
      })();
      return;
    }
    if (!host) return fail(id, new Error('the machine is not ready yet (init first)'));
    try {
      reply(id, host.handle(command));
    } catch (e) {
      fail(id, e);
    }
  });
  return () => clearInterval(timer);
}
