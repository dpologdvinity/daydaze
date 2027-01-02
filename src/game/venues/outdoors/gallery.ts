// Gallery 44 on Gallery Row: a white-cube gallery. Six pieces round the
// walls, two sculptures on plinths, a long bench down the middle, and an
// easel by the open wall where the player paints a piece of their own and
// hangs it (painting.ts), plus a designated private mural board. One layout, shared by the room's floor and
// blockers (rooms.ts), its seats and the client's scene.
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
export const BOUNDS = { x0: -9, x1: 9, z0: -7, z1: 6 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const GALLERY_DOOR = {
  position: [36, -245.5] as const,
  landing: [36, -249.5] as const,
};

/** The bench down the middle, sat on from either side. */
export const BENCH = { x0: -1.4, x1: 1.4, z0: -0.25, z1: 0.25 } as const;
/** Sculptures on plinths. */
export const PLINTHS: readonly Vec2[] = [
  [-5, -1.5],
  [5, -1.5],
  // the bust in the back corner, beside the easel's wall
  [6.6, -5.4],
];
/** Three consignment plinths along the west wall for the player's potted work. */
export const CONSIGN_PLINTHS: readonly Vec2[] = [
  [-7.6, -3.5],
  [-7.6, -1],
  [-7.6, 1.5],
];
/** The gallerist's desk by the door: a laptop, a guest book, a card reader. */
export const DESK = { x0: 5.4, x1: 7.4, z0: 1.9, z1: 2.6 } as const;
/** The easel, and where on the back wall the player's painting hangs. */
export const EASEL: Vec2 = [-2.2, -4.7];
/** The back-wall slot for the player's painting: x center, y center above the
 * floor, and the largest side (all meters). */
export const OPEN_WALL = { x: 1.2, y: 2.4, size: 1.8 } as const;
/** Freestanding legal mural board by the left entrance bay, facing into the gallery. */
export const MURAL_WALL = {
  x: -4.9,
  z: 4.6,
  width: 3.6,
  height: 3.0,
  depth: 0.18,
} as const;

/**
 * Meshy decor. The mobile hangs from the ceiling over the bench (its origin
 * is its top, so `y` is where the cord meets the ceiling) and takes no floor
 * space. The Viridian Fold stands on its own square foot in a bay on the
 * left wall, between the two hung pieces there.
 */
export const DECOR = {
  mobile: { at: [-0.9, 4.98, 0.4], width: 2, depth: 0.382, height: 2.303 },
  fold: {
    at: [-7.4, -2.1],
    yaw: Math.PI / 2,
    width: 0.549,
    depth: 0.563,
    height: 1.8,
  },
} as const;
/** Half the Viridian Fold's square foot, with a little slack (meters). */
const FOLD_HALF = 0.3;

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(BENCH.x0, BENCH.z0, BENCH.x1, BENCH.z1),
  ...PLINTHS.map(([x, z]) => box(x - 0.4, z - 0.4, x + 0.4, z + 0.4)),
  box(EASEL[0] - 0.4, EASEL[1] - 0.3, EASEL[0] + 0.4, EASEL[1] + 0.3),
  box(DESK.x0, DESK.z0, DESK.x1, DESK.z1),
  box(
    MURAL_WALL.x - MURAL_WALL.width / 2,
    MURAL_WALL.z - MURAL_WALL.depth / 2,
    MURAL_WALL.x + MURAL_WALL.width / 2,
    MURAL_WALL.z + MURAL_WALL.depth / 2,
  ),
  box(
    DECOR.fold.at[0] - FOLD_HALF,
    DECOR.fold.at[1] - FOLD_HALF,
    DECOR.fold.at[0] + FOLD_HALF,
    DECOR.fold.at[1] + FOLD_HALF,
  ),
];
