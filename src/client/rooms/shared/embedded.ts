// Whether a room is drawn inside the city (a walk-in venue in its storefront
// shell, #669) rather than as its own scene. Embedded, a room leaves the
// scene-level things to the city: no background, sky light, environment
// map, real lights, mirror floor, exit pads or arrival greeting.
import { createContext, useContext } from "react";

export const EmbeddedRoom = createContext(false);

/** True when this room is drawn inside the city. */
export function useEmbedded(): boolean {
  return useContext(EmbeddedRoom);
}
