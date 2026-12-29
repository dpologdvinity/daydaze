// Outdoor smoking spots: where in the city or on rooftops a player can smoke
// after dark (behind ADULT_OK). Pure data and geometry; the client's overlay
// and smoke/lighter visuals read it.

import type { RoomId } from "../../rooms.ts";
import type { Vec2 } from "../../core/walk.ts";
import { BONFIRES } from "../layout.ts";
import { DECK as BOARDWALK_DECK } from "../buildings/boardwalk.ts";
import { DECK as SKYLARK_DECK } from "../../venues/nightlife/rooftop.ts";
import { daylightAt } from "../weather/daylight.ts";

export type SmokingSpotId =
  "boardwalk-bench" | "beach-fire" | "skylark-rooftop";

/** A circular zone where smoking is allowed: it applies only in `room`, with
 * `center` as [x, z] in that room's meters and `radius` in meters. */
export type SmokingSpot = {
  id: SmokingSpotId;
  name: string;
  room: RoomId;
  center: Vec2;
  radius: number;
};

/**
 * The designated outdoor spots where smoking (joint or vape) is permitted:
 * - Boardwalk benches along Beachside deck
 * - Beach bonfire circles on the sand
 * - Skylark rooftop bar deck (open outdoor area)
 */
export const SMOKING_SPOTS: readonly SmokingSpot[] = [
  {
    id: "boardwalk-bench",
    name: "Boardwalk Bench",
    room: "city",
    center: [6, (BOARDWALK_DECK.z0 + BOARDWALK_DECK.z1) / 2],
    radius: 4.5,
  },
  {
    id: "beach-fire",
    name: "Beach Bonfire",
    room: "city",
    center: [BONFIRES[1][0], BONFIRES[1][1]],
    radius: 5.0,
  },
  {
    id: "skylark-rooftop",
    name: "Skylark Rooftop",
    room: "rooftop-bar",
    center: [
      (SKYLARK_DECK.x0 + SKYLARK_DECK.x1) / 2,
      (SKYLARK_DECK.z0 + SKYLARK_DECK.z1) / 2,
    ],
    radius: 7.5,
  },
];

/**
 * Whether the local city/room light counts as "after dark" at city `hour`
 * (0..24): when sun is low (sun < 0.25) or neon has kicked on (neon > 0.45).
 * Equivalent to evening dusk into late night (and the hours before dawn).
 */
export function isAfterDark(hour: number): boolean {
  const d = daylightAt(hour);
  return d.sun < 0.25 || d.neon > 0.45;
}

/**
 * Finds if a player at `pos` ([x, z] meters in `room`) is within an allowed
 * smoking spot: the first one whose radius reaches her, or null. The caller
 * still gates smoking on ADULT_OK and isAfterDark.
 */
export function smokingSpotAt(
  room: RoomId,
  pos: readonly [number, number],
): SmokingSpot | null {
  for (const spot of SMOKING_SPOTS) {
    if (spot.room !== room) continue;
    const dist = Math.hypot(pos[0] - spot.center[0], pos[1] - spot.center[1]);
    if (dist <= spot.radius) return spot;
  }
  return null;
}
