import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MachineStatus } from '../../runtime/protocol';
import { throttleStatuses } from './statusThrottle';

const status = (running: boolean, frames: number) => ({ running, frames }) as MachineStatus;

describe('throttleStatuses (T-023)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows running statuses at most every 100 ms, the latest one', () => {
    const shown: number[] = [];
    const on = throttleStatuses(
      (s) => shown.push(s.frames),
      100,
      () => Date.now(),
    );
    for (let f = 1; f <= 50; f++) {
      on(status(true, f));
      vi.advanceTimersByTime(20); // 50 statuses a second
    }
    expect(shown.length).toBeGreaterThanOrEqual(9);
    expect(shown.length).toBeLessThanOrEqual(11);
    expect(shown[0]).toBe(1);
    vi.advanceTimersByTime(200);
    expect(shown.at(-1)).toBe(50); // the last one is not lost
  });

  it('shows a paused status at once and drops the running one still waiting', () => {
    const shown: string[] = [];
    const on = throttleStatuses(
      (s) => shown.push(`${s.running}:${s.frames}`),
      100,
      () => Date.now(),
    );
    on(status(true, 1));
    on(status(true, 2)); // waits
    on(status(false, 3));
    vi.advanceTimersByTime(500);
    expect(shown).toEqual(['true:1', 'false:3']);
    on(status(false, 4)); // every paused status (each step) goes through
    expect(shown.at(-1)).toBe('false:4');
  });
});
