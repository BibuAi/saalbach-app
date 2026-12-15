import { Router, type Place, type Route } from '@/lib/router';
import { graph } from '@/lib/resort';
import { createStore } from './create';

let instance: Router | null = null;
export function getRouter(): Router {
  if (!instance) instance = new Router(graph);
  return instance;
}

interface RouteState {
  route: Route | null;
  to: Place | null;
  fromLabel: string | null;
  version: number;
}

/** Aktive Route (wird auf der Karte eingeblendet). */
export const routeStore = createStore<RouteState>({ route: null, to: null, fromLabel: null, version: 0 });
export const useActiveRoute = () => routeStore.use((s) => s);
export function setActiveRoute(route: Route | null, to: Place | null, fromLabel: string | null) {
  routeStore.set((s) => ({ route, to, fromLabel, version: s.version + 1 }));
}
