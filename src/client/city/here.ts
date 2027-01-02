// Where the player is in the city (neighborhood, park flag and the walk-in
// venue she stands in): a tiny store the city scene writes and the HUD,
// panels and audio read.
import { useSyncExternalStore } from "react";
import type { Neighborhood } from "../../game/city/layout.ts";
import {
  WALK_INS,
  venueFor,
  type WalkIn,
} from "../../game/city/buildings/walkIns.ts";
import type { RoomId } from "../../game/core/roomTypes.ts";

// The city neighborhood the player is walking through, for the HUD title.
// The city scene writes it each frame; it only notifies on a change.
const listeners = new Set<() => void>();
let current: Neighborhood = "downtown";

/** HUD title for each neighborhood id. */
export const NEIGHBORHOOD_NAMES: Record<Neighborhood, string> = {
  downtown: "Downtown",
  "nightlife-row": "Nightlife Row",
  beachside: "Beachside",
  "little-manila": "Little Manila",
  "arts-district": "Arts District",
  "chinatown-koreatown": "Chinatown & Koreatown",
  uptown: "Uptown",
  suburbia: "Suburbia",
  fairground: "The Fairground",
};

/** Records the current neighborhood; notifies only on a change. */
export function setNeighborhood(next: Neighborhood): void {
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l());
}

// Shared subscribe for the neighborhood store (stable identity for React).
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** React hook: the neighborhood the player is in. */
export function useNeighborhood(): Neighborhood {
  return useSyncExternalStore(subscribe, () => current);
}

// Whether the player is inside Uptown's park (the ambience adds birds and the
// fountain); written by the city scene, like the neighborhood.
const parkListeners = new Set<() => void>();
let inParkNow = false;

/** Records whether the player is in the park; notifies only on a change. */
export function setInPark(next: boolean): void {
  if (next === inParkNow) return;
  inParkNow = next;
  parkListeners.forEach((l) => l());
}

/** React hook: whether the player is inside the park. */
export function useInPark(): boolean {
  return useSyncExternalStore(
    (listener) => {
      parkListeners.add(listener);
      return () => parkListeners.delete(listener);
    },
    () => inParkNow,
  );
}

// The walk-in venue she is standing inside (game/city/buildings/walkIns.ts), or null
// on the street, so a venue's panels show once she walks in.
const venueListeners = new Set<() => void>();
let venueNow: RoomId | null = null;

/** Records the walk-in venue she stands in (null on the street). */
export function setWalkInVenue(next: RoomId | null): void {
  if (next === venueNow) return;
  venueNow = next;
  venueListeners.forEach((l) => l());
}

/** Non-reactive reader for the walk-in venue she stands in (null on the street). */
export function getWalkInVenue(): RoomId | null {
  return venueNow;
}

/** React hook: the walk-in venue she is inside, or null. */
export function useWalkInVenue(): RoomId | null {
  return useSyncExternalStore(
    (listener) => {
      venueListeners.add(listener);
      return () => venueListeners.delete(listener);
    },
    () => venueNow,
  );
}

// Whether the city camera is pulled out to the overview (bays off): indoor
// walk-in culling turns off there so layers visible from above stay drawn.
const overviewListeners = new Set<() => void>();
let overviewNow = false;

/** Records whether the camera is in the overview; notifies on a change. */
export function setCityOverview(next: boolean): void {
  if (next === overviewNow) return;
  overviewNow = next;
  overviewListeners.forEach((l) => l());
}

/** React hook: whether the city camera is in the overview. */
export function useCityOverview(): boolean {
  return useSyncExternalStore(
    (listener) => {
      overviewListeners.add(listener);
      return () => overviewListeners.delete(listener);
    },
    () => overviewNow,
  );
}

/**
 * The walk-in placement she stands inside when `active` is true and the
 * camera is not in overview mode (used by the low tier to drop
 * distant/occluded city detail while keeping front-facade sightlines), else
 * null.
 */
export function useIndoorWalkIn(active: boolean): WalkIn | null {
  const venue = useWalkInVenue();
  const overview = useCityOverview();
  if (!active || overview || venue === null) return null;
  return WALK_INS.find((w) => w.venue === venue) ?? null;
}

/**
 * The venue she is in: the room itself, or in the city the walk-in interior
 * she stands inside (else "city"), so per-venue panels, audio, visits and
 * night looks key off one value (#668).
 */
export function useVenue(room: RoomId): RoomId {
  return venueFor(room, useWalkInVenue());
}
