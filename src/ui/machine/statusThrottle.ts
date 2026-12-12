// While the C64 runs, the worker sends about 50 statuses a second (docs/runtime.md). Rendering the
// registers, memory and debugger views for each one keeps the page's main thread busy, badly so
// in React's development build (T-023). The views get running statuses at most every
// RUNNING_STATUS_MS; a status of a paused machine, and the first one after a pause, go through at
// once, so what the debugger shows after a move is always the machine's latest state.
import type { MachineStatus } from '../../runtime/protocol';

/** Shortest time between two running statuses shown (10 per second). */
export const RUNNING_STATUS_MS = 100;

/** Returns the listener for incoming statuses; `apply` receives the ones to show. */
export function throttleStatuses(
  apply: (s: MachineStatus) => void,
  ms = RUNNING_STATUS_MS,
  now: () => number = () => performance.now(),
): (s: MachineStatus) => void {
  let last = -Infinity;
  let pending: MachineStatus | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const show = (s: MachineStatus) => {
    last = now();
    apply(s);
  };
  return (s) => {
    if (!s.running) {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
      show(s);
      return;
    }
    const wait = last + ms - now();
    if (wait <= 0 && !timer) {
      show(s);
      return;
    }
    pending = s;
    timer ??= setTimeout(
      () => {
        timer = null;
        const p = pending;
        pending = null;
        if (p) show(p);
      },
      Math.max(0, wait),
    );
  };
}
