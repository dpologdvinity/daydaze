// Loft Studios on Gallery Row: a rehearsal loft with a grand piano, a drum
// kit, a marimba and a light-up floor piano. Walk up to one (or pick it on
// the panel) and play its eight notes from the panel or the keys 1 to 8.
// One layout, shared by the room's floor and blockers (rooms.ts) and the
// client's scene.
import type { Vec2 } from "../../core/walk.ts";

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The room's walkable extent in room-local meters (x east, z south). */
export const BOUNDS = { x0: -8, x1: 8, z0: -6, z1: 6 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const STUDIO_DOOR = {
  position: [-168, -266.4] as const,
  landing: [-168, -263] as const,
};

/** The four playable instruments. */
export type Station = "piano" | "drums" | "marimba" | "floor_piano";

/** Each instrument: where it stands, its half-size footprint (x, z), where you
 * play it, and `walkOn` for the one you walk on (it adds no blocker). */
export const STATIONS: Record<
  Station,
  { at: Vec2; half: Vec2; player: Vec2; walkOn?: true }
> = {
  piano: { at: [-4.6, -3.4], half: [1, 1.3], player: [-4.6, -1.6] },
  drums: { at: [4.4, -3.6], half: [1.2, 1], player: [4.4, -2] },
  marimba: { at: [0, -4.4], half: [1.2, 0.45], player: [0, -3.4] },
  // the floor piano lies flat: you walk on it
  floor_piano: {
    at: [0, 1.2],
    half: [2.4, 0.7],
    player: [0, 1.2],
    walkOn: true,
  },
};

// The studio scans these every frame, so collect the station IDs once.
const STATION_IDS = Object.keys(STATIONS).filter(isStation);

/** The station you're standing at, within 1.6 m of where it's played. */
export function stationNear(p: Vec2): Station | null {
  let best: Station | null = null;
  let bestD = 1.6;
  for (const id of STATION_IDS) {
    const [x, z] = STATIONS[id].player;
    const d = Math.hypot(p[0] - x, p[1] - z);
    if (d <= bestD) {
      best = id;
      bestD = d;
    }
  }
  return best;
}

/** Type guard: whether `id` is a station key. */
export function isStation(id: string): id is Station {
  // hasOwn, not `in`: `in` also matches inherited keys such as "toString".
  return Object.hasOwn(STATIONS, id);
}

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = Object.values(STATIONS)
  .filter((s) => !s.walkOn)
  .map(({ at: [x, z], half: [hx, hz] }) => box(x - hx, z - hz, x + hx, z + hz));
