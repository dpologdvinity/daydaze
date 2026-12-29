// Sugar Rush: a Y2K pop club on Nightlife Row's south side, two doors east
// of Pulse. One layout, shared by the room's floor and blockers (rooms.ts),
// its seats and the client's scene.
import type { Vec2 } from "../../core/walk.ts";

/** The walkable extent (room-local meters, x east, z south): back wall at z0,
 * the street door at z1. */
export const FLOOR_BOUNDS = { x0: -5.6, x1: 5.6, z0: -5.6, z1: 6.2 } as const;

/** The dance floor's center, in front of the DJ. */
export const DANCE: Vec2 = [0, 0.4];

/** The DJ booth at the back, between two dancers' podiums. */
export const DJ = { x0: -1.1, x1: 1.1, z0: -5.6, z1: -4.5 } as const;
/** The two podiums' centers (room-local meters). */
export const PODIUMS: readonly Vec2[] = [
  [-3.4, -4.6],
  [3.4, -4.6],
];
/** A podium's radius (meters; its blocker is the bounding square), and the
 * height of its top above the floor. */
export const PODIUM_RADIUS = 0.7;
export const PODIUM_TOP = 0.5;

/** The bar along the east wall: its front at x = BAR.front. */
export const BAR = { front: 4.8, back: 5.5, z0: -2, z1: 3 } as const;
/** Bar stools: all at x = STOOL_X, at each z in STOOL_ZS. */
export const STOOL_X = 4.35;
export const STOOL_ZS: readonly number[] = [-1.3, -0.1, 1.1, 2.3];

/** Inflatable chairs along the west wall, facing the dance floor. */
/** Chairs sit at x = CHAIR_X, one per z in CHAIR_ZS. */
export const CHAIR_X = -5.2;
export const CHAIR_ZS: readonly number[] = [-1.6, 0.4, 2.4];

// Corner spots (room-local meters) for the Meshy props below.
const TREE_AT: Vec2 = [5.0, -4.2];
const MOON_AT: Vec2 = [-4.4, -5.7];

/** The Blackberry Sugar twisted ribbon tree (Meshy): 2.26 x 1.02 m and 3 m tall
 * as made, shown at 0.8x so it reads 1.81 x 0.82 x 2.4 m. It stands in the
 * north-east corner between the east podium (to x 4.1) and the bar's back end
 * (z -2), turned a quarter so its wide canopy runs along the east wall; only
 * its 0.82 m round plinth blocks. (The south-east corner holds the gumball
 * machines.) */
export const RIBBON_TREE = {
  model: "sugar-rush-twisted-ribbon-tree",
  at: TREE_AT,
  yaw: Math.PI / 2,
  size: { width: 1.81, depth: 0.82, height: 2.4 },
  plinthHalf: 0.41,
} as const;

/** The Peach Moon candy moon (Meshy): 1.16 x 0.72 m and 1.8 m tall as made,
 * shown at 0.85x (0.99 x 0.61 x 1.53 m). It stands on a pink acrylic shelf
 * fixed to the back wall over the west podium, shelf top at `shelfTop`: above
 * the dancer's head (podium 0.5 m plus a 1.7 m doll) and clear of the neon
 * sign, which spans x -2.6 to 2.6. Out of reach, so it never blocks. */
export const CANDY_MOON = {
  model: "sugar-rush-candy-moon",
  at: MOON_AT,
  shelfTop: 2.4,
  shelf: { width: 1.2, depth: 0.6, thick: 0.08 },
  size: { width: 0.99, depth: 0.61, height: 1.53 },
} as const;

/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.8];
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const SUGAR_RUSH_DOOR = {
  position: [156, 12.5] as const,
  landing: [156, 9] as const,
};

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  FLOOR_BOUNDS.x0,
  FLOOR_BOUNDS.z0,
  FLOOR_BOUNDS.x1,
  FLOOR_BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(DJ.x0, DJ.z0, DJ.x1, DJ.z1),
  ...PODIUMS.map(([x, z]) =>
    box(
      x - PODIUM_RADIUS,
      z - PODIUM_RADIUS,
      x + PODIUM_RADIUS,
      z + PODIUM_RADIUS,
    ),
  ),
  box(BAR.front, BAR.z0, BAR.back, BAR.z1),
  // the chairs, their fronts left clear by a body's width for walking up
  ...CHAIR_ZS.map((z) => box(-5.7, z - 0.4, CHAIR_X + 0.1, z + 0.4)),
  // the ribbon tree's plinth
  box(
    RIBBON_TREE.at[0] - RIBBON_TREE.plinthHalf,
    RIBBON_TREE.at[1] - RIBBON_TREE.plinthHalf,
    RIBBON_TREE.at[0] + RIBBON_TREE.plinthHalf,
    RIBBON_TREE.at[1] + RIBBON_TREE.plinthHalf,
  ),
];
