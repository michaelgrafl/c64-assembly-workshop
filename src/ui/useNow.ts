import { useEffect, useState } from 'react';

/**
 * The time for rendering, ms since 1970, refreshed every `everyMs` (so "due today" moves on past
 * midnight). Components read the clock through this, never during render.
 */
export function useNow(everyMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}
