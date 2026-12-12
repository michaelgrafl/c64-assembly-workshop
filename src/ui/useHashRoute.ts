import { useEffect, useState } from 'react';

export type Route = 'workbench' | 'map';

/** Maps a location hash to a route. Hash routing keeps the app servable from any static host. */
export function parseRoute(hash: string): Route {
  return hash.replace(/^#\/?/, '') === 'map' ? 'map' : 'workbench';
}

export const routeHref: Record<Route, string> = { workbench: '#/', map: '#/map' };

export function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
