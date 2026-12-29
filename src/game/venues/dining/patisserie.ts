// Sucre, the patisserie on Park Avenue: a pink and mint salon de the. A
// long glass case of cakes and macarons, a marble stand where the player
// builds a macaron tower (macaronTower.ts), cafe tables under a crystal
// chandelier and Colette behind the case. One layout, shared by the room's
// floor and blockers (rooms.ts), its seats and the client's scene.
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
export const BOUNDS = { x0: -7, x1: 7, z0: -6, z1: 6 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const PATISSERIE_DOOR = {
  position: [262, -244.6] as const,
  landing: [262, -248.6] as const,
};

/** The pastry case along the back, and Colette behind it. */
export const CASE = { x0: -4.5, x1: 4.5, z0: -4.4, z1: -3.6 } as const;
/** Where Colette stands (room-local meters). */
export const BAKER: Vec2 = [1.5, -5.1];
/** The Meshy ribbon counter (public/models/meshy/sucre-patisserie/), three
 * modules end to end along the case, 9 m in all, as its visible face. Shipped
 * each is 3 x 0.751 x 1.063 m (used as shipped) with a flat back, set a hand
 * behind the case's front so the pink panels are hidden, and a front that
 * curves in towards the ends: `RIBBON_FRONT` is that edge's half profile
 * (x from the module's middle, z from its middle), measured from the model
 * where the body is at its fullest. The blockers follow the same outline. */
export const RIBBON_COUNTER = {
  width: 3,
  depth: 0.751,
  height: 1.063,
  /** Each module's center; the back plane sits 0.12 m behind the case front. */
  at: [-3, 0, 3].map((x): Vec2 => [x, CASE.z1 - 0.12 + 0.751 / 2]),
} as const;
/** Half the front profile as [dx, dz] offsets (meters) from a module's middle;
 * the other half mirrors it in x. */
const RIBBON_FRONT: readonly (readonly [number, number])[] = [
  [0, 0.38],
  [0.3, 0.38],
  [0.6, 0.36],
  [0.9, 0.32],
  [1.05, 0.29],
  [1.2, 0.26],
  [1.35, 0.2],
  [1.5, 0.08],
];

/** The marble stand the macaron tower goes up on. */
export const STAND: Vec2 = [-4.6, 0.2];
/** Cafe table centers (room-local meters), two chairs each. */
export const TABLES: readonly Vec2[] = [
  [1.2, 0.6],
  [4.4, 0.6],
  [2.8, 3.2],
];

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** One ribbon module's base: the flat back, then the front curve end to end. */
function ribbonBase([cx, cz]: Vec2): Vec2[] {
  const half = RIBBON_COUNTER.depth / 2;
  const front = [...RIBBON_FRONT].reverse();
  return [
    [cx - RIBBON_COUNTER.width / 2, cz - half],
    [cx + RIBBON_COUNTER.width / 2, cz - half],
    ...front.map(([dx, dz]): Vec2 => [cx + dx, cz + dz]),
    ...RIBBON_FRONT.slice(1).map(([dx, dz]): Vec2 => [cx - dx, cz + dz]),
  ];
}

/** The modules' footprints: blockers, and the stand-in if the model fails. */
export const RIBBON_BASES: readonly (readonly Vec2[])[] =
  RIBBON_COUNTER.at.map(ribbonBase);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(CASE.x0, CASE.z0, CASE.x1, CASE.z1),
  // the shelving behind the baker along the back wall
  box(CASE.x0, -6, CASE.x1, -5.6),
  ...RIBBON_BASES,
  box(STAND[0] - 0.5, STAND[1] - 0.5, STAND[0] + 0.5, STAND[1] + 0.5),
  ...TABLES.map(([x, z]) => box(x - 0.4, z - 0.4, x + 0.4, z + 0.4)),
];
