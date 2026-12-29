// A tiny module-level store: `get` for frame loops, `use` for components, so
// the 3D scene and the overlay read the same state without a provider. Every
// room session and panel that shares state between the canvas and the HUD uses
// one. State is replaced, never mutated, so `use` re-renders on each `set`.
import { useSyncExternalStore } from "react";

/** A module-level state the 3D scene and the overlay both read: `get` for
 * frame loops, `use` for components, `set` merges and notifies (every
 * subscriber, even when nothing changed). `get` returns the same object until
 * the next `set`. */
export function createStore<T extends object>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  };
  const get = () => state;
  return {
    get,
    set(next: Partial<T>) {
      state = { ...state, ...next };
      for (const l of listeners) l();
    },
    subscribe,
    use: () => useSyncExternalStore(subscribe, get, get),
  };
}
