import { useEffect, useState } from 'react';

export const ROUTES = ['overview', 'monitors', 'incidents', 'settings'] as const;
export type RouteId = (typeof ROUTES)[number];

function parseRoute(hash: string): RouteId {
  const id = hash.replace(/^#\/?/, '') as RouteId;
  return (ROUTES as readonly string[]).includes(id) ? id : 'overview';
}

/** Tracks the active view from the URL hash. */
export function useRoute(): RouteId {
  const [route, setRoute] = useState<RouteId>(() => parseRoute(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}
