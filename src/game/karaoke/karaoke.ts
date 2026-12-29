// The Karaoke Loft: up a stair off Bassline Alley, a low-lit room with a
// stage, a big lyric screen and booths. One layout, shared by the room's
// floor and blockers (rooms.ts), its seats and the client's scene. Coordinates
// are room-local [x, z] meters (+x east, +z south, so the stage at -z is the far
// north end and the door at +z the near end), except KARAOKE_DOOR, which is in
// city coordinates.
import type { Vec2 } from "../core/walk.ts";

/** The walkable floor, meters: the stage at the back (around z = -5), the door at the front. */
export const FLOOR_BOUNDS = { x0: -5.6, x1: 5.6, z0: -4.6, z1: 5.4 } as const;

/**
 * The stage: a lit platform across the back, almost flush (walkers have no
 * floor heights, so a real step would swallow the singer's feet). Extents in
 * meters; it reaches slightly past the walkable floor at the far end, and
 * `height` is how far it stands above the floor.
 */
export const STAGE = {
  x0: -3,
  x1: 3,
  z0: -5.8,
  z1: -3.6,
  height: 0.06,
} as const;

/** Where you stand to sing: the mic stand, center stage ([x, z] meters). */
export const MIC: Vec2 = [0, -4.4];

/**
 * Booths along both side walls: a banquette against the wall, its two seats
 * turned to watch the stage, a drinks ledge on the wall above. `BOOTH_ZS` are
 * the booths' centers along z (meters) and `BOOTH_SEAT_X` the seats' distance
 * from the middle, to the west (-x) and east (+x) walls.
 */
export const BOOTH_ZS: readonly number[] = [-1.2, 2.4];
export const BOOTH_SEAT_X = 5.05;

/** Every booth seat: both sides, both booths, two to a banquette. */
export const BOOTH_SEATS: readonly Vec2[] = BOOTH_ZS.flatMap((z) =>
  [-1, 1].flatMap((side) =>
    [-0.45, 0.45].map((dz): Vec2 => [side * BOOTH_SEAT_X, z + dz]),
  ),
);

/**
 * The exit pad at the door end, where you step out of the room, and the spot
 * you appear when you come in ([x, z], room-local).
 */
export const EXIT: Vec2 = [0, 5];
export const SPAWN: Vec2 = [0, 3.8];
/**
 * The door's place in the city: `position` where the stair door is and
 * `landing` where you stand when you come back out, [x, z] in city meters
 * (the landing is 3 m east of the door).
 */
export const KARAOKE_DOOR = {
  position: [128, 66] as const,
  landing: [131, 66] as const,
};

/** A rectangle as a four-corner polygon, clockwise from the min corner. */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The floor outline as a polygon (for walking and clamping). */
export const FLOOR: readonly Vec2[] = box(
  FLOOR_BOUNDS.x0,
  FLOOR_BOUNDS.z0,
  FLOOR_BOUNDS.x1,
  FLOOR_BOUNDS.z1,
);

/** Nothing on the floor blocks: the stage is walked onto to sing, and the
 * booths' drinks sit on a ledge on the wall. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [];
