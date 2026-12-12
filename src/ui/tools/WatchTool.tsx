// The watch list: single bytes the learner names, kept in localStorage.
import { useEffect, useMemo } from 'react';
import type { MemoryRange } from '../../runtime/protocol';
import { bytesAt } from '../machine/format';
import { WatchList, type Watch } from '../machine/WatchList';
import { useToolState, useWatch, type ToolProps } from './kit';

const WATCH_KEY = 'workbench.watches';

function loadWatches(): Watch[] {
  try {
    const w = JSON.parse(localStorage.getItem(WATCH_KEY) ?? 'null') as Watch[] | null;
    if (Array.isArray(w) && w.every((x) => typeof x.addr === 'number')) return w;
  } catch {
    // ignore
  }
  return [
    { addr: 0xd020, name: 'border colour' },
    { addr: 0xd021, name: 'background colour' },
  ];
}

export function WatchTool({ status, labels }: ToolProps) {
  const [watches, setWatches] = useToolState<Watch[]>('watch.list', loadWatches);
  useEffect(() => {
    try {
      localStorage.setItem(WATCH_KEY, JSON.stringify(watches));
    } catch {
      // ignore
    }
  }, [watches]);

  const ranges = useMemo<MemoryRange[]>(
    () => watches.map((w) => ({ addr: w.addr, length: 1 })),
    [watches],
  );
  useWatch(ranges);
  const values = watches.map((w) => {
    const b = bytesAt(status, w.addr, 1);
    return b ? { value: b.bytes[0]!, changed: b.changed[0] === 1 } : null;
  });

  return <WatchList watches={watches} onChange={setWatches} labels={labels} values={values} />;
}
