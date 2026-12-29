// A one-bit request from the world (the bus stop's map board) for the city
// map. The overlay (`../hud/Overlay.tsx`) opens it and clears the request, and
// `menus/Onboarding.tsx` uses `requestCityMap` for its "Open the city map" button.
// A hand-rolled external store (module state plus listeners) read through
// useSyncExternalStore, rather than a `createStore`.
import { useSyncExternalStore } from "react";

/** Something in the world (the bus stop's map board) asked for the city
 * map; the overlay opens it and clears the request. */
let requested = false;
// Subscribed components' change callbacks.
const listeners = new Set<() => void>();

/** Raises the request and tells subscribers. */
export function requestCityMap() {
  requested = true;
  for (const l of listeners) l();
}

/** Lowers the request once the map has been opened. */
export function clearCityMapRequest() {
  requested = false;
  for (const l of listeners) l();
}

/** True while a request is waiting. The server snapshot is the same flag. */
export function useCityMapRequest(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => requested,
    () => requested,
  );
}
