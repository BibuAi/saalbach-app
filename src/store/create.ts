import { useSyncExternalStore } from 'react';

export interface Store<S> {
  get: () => S;
  set: (next: Partial<S> | ((s: S) => Partial<S>)) => void;
  subscribe: (fn: () => void) => () => void;
  use: <T>(sel: (s: S) => T) => T;
}

/** Minimaler globaler Store (ohne Zusatzpaket). */
export function createStore<S extends object>(initial: S): Store<S> {
  let state = initial;
  const subs = new Set<() => void>();
  const get = () => state;
  const set: Store<S>['set'] = (next) => {
    const patch = typeof next === 'function' ? next(state) : next;
    state = { ...state, ...patch };
    subs.forEach((f) => f());
  };
  const subscribe = (fn: () => void) => {
    subs.add(fn);
    return () => {
      subs.delete(fn);
    };
  };
  function use<T>(sel: (s: S) => T): T {
    return useSyncExternalStore(subscribe, () => sel(state), () => sel(state));
  }
  return { get, set, subscribe, use };
}
