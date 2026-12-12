import { useEffect, useState } from 'react';

/**
 * `#/` continues where the learner left off, `#/lesson/2.3` opens a lesson, `#/map` is the course
 * map (for now the lesson list). Hash routing keeps the app servable from any static host.
 */
export type Route = { page: 'lesson'; lesson: string | null } | { page: 'map' };

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  if (path === 'map') return { page: 'map' };
  const m = /^lesson\/([0-9]+\.[0-9]+)\/?$/.exec(path);
  return { page: 'lesson', lesson: m ? m[1]! : null };
}

export const routeHref = {
  continue: '#/',
  map: '#/map',
  lesson: (id: string) => `#/lesson/${id}`,
};

export function useHashRoute(): Route {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return parseRoute(hash);
}
