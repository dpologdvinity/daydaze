// Whether a room is drawn inside the city (a walk-in venue in its storefront
// shell, #669) rather than as its own scene. Embedded, a room leaves the
// scene-level things to the city: no background, sky light, environment
// map, real lights, mirror floor, exit pads or arrival greeting. The provider
// is `city/buildings/WalkInInteriors.tsx`; the shared pieces that read it are
// `Floor`, `PortalPads`, `HdriLight` and `DaySky`.
import { createContext, useContext } from "react";

/** The context's value is true only below the city's walk-in interiors. */
export const EmbeddedRoom = createContext(false);

/** True when this room is drawn inside the city. */
export function useEmbedded(): boolean {
  return useContext(EmbeddedRoom);
}
