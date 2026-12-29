// Vinyl Vault on Gallery Row: a record shop of crates down the middle,
// album covers framed up the walls, a listening booth and the counter with
// two turntables. One layout, shared by the room's floor and blockers
// (rooms.ts) and the client's scene.
import { archLegs, fitArch } from "../../city/street/meshyArch.ts";
import { vec2 } from "../../core/typed.ts";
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
export const VAULT_DOOR = {
  position: [-170, -245.5] as const,
  landing: [-170, -249.5] as const,
};

/** Crate tables: x center, z from z0 to z1, 1 m wide. */
export const CRATES: readonly { x: number; z0: number; z1: number }[] = [
  { x: -4.5, z0: -3.5, z1: 1.5 },
  { x: -1.5, z0: -3.5, z1: 1.5 },
  { x: 1.5, z0: -3.5, z1: 1.5 },
];
/** The counter with the two turntables, and the clerk behind it. */
export const COUNTER = { x0: 4.2, x1: 7.4, z0: -1.2, z1: 0 } as const;
export const CLERK: Vec2 = [5.8, -1.9];
/** The listening booth in the back corner. */
export const BOOTH = { x0: 5, x1: 8, z0: -6, z1: -3.6 } as const;

/** The Meshy sound crown (public/models/meshy/vinyl-vault/): an arch standing
 * behind the counter's clerk, its open front to the shop floor. Shipped it is
 * 2.24 x 0.727 x 2.944 m with its legs 0.61 m either side of the middle at the
 * narrowest, fitted to 2.5 m tall; the blockers take the same numbers. */
const CROWN = fitArch(
  { width: 2.24, depth: 0.727, height: 2.944, gap: 0.61 },
  { height: 2.5 },
);
/** Center of the crown's base, just behind the clerk (room-local meters). */
const CROWN_AT = vec2(CLERK[0], -2.7);
/** The arch's placement: where it stands, the fitted size and opening from
 * `fitArch`, and its two legs. */
export const SOUND_CROWN = {
  at: CROWN_AT,
  fit: CROWN.fit,
  opening: CROWN.opening,
  /** The legs' footprints: blockers, and the stand-in if the model fails. */
  legs: archLegs(CROWN_AT, CROWN),
} as const;

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  ...CRATES.map((c) => box(c.x - 0.5, c.z0, c.x + 0.5, c.z1)),
  box(COUNTER.x0, COUNTER.z0, COUNTER.x1, COUNTER.z1),
  box(BOOTH.x0, BOOTH.z0, BOOTH.x1, BOOTH.z1),
  ...SOUND_CROWN.legs,
];
