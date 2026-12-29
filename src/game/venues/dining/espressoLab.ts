// Espresso Lab on Gallery Row: a third-wave coffee bar. A long counter with
// a chrome espresso machine and a pastry case, a chalkboard menu, shelves
// of bean bags, cafe tables by the window and a barista station where the
// player can take a shift (barista.ts). One layout, shared by the room's
// floor and blockers (rooms.ts), its seats and the client's scene.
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
export const BOUNDS = { x0: -7, x1: 7, z0: -6, z1: 6 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 4.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 5.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const ESPRESSO_DOOR = {
  position: [-32, -245.5] as const,
  landing: [-32, -249.5] as const,
};

/** The counter along the back, the machine on it and the barista behind. */
export const COUNTER = { x0: -5, x1: 4, z0: -4.2, z1: -3.4 } as const;
/** The machine's x along the counter (room-local meters). */
export const MACHINE_X = -1.5;
/** Where the barista stands behind the counter (room-local meters). */
export const BARISTA: Vec2 = [-3, -5];
/** Cafe table centers (room-local meters), two chairs each; each blocks a
 * 0.8 m square. */
export const TABLES: readonly Vec2[] = [
  [-4.6, 1.4],
  [-1.6, 2.4],
  [4.4, 0.6],
  [4.4, 3.4],
];

/** The plywood back counter under the shelves, behind the service line: its
 * top is where the Meshy roaster stands. */
export const BACK_COUNTER = {
  x0: COUNTER.x0,
  x1: COUNTER.x1,
  z0: -6,
  z1: -5.5,
  top: 0.94,
} as const;
/** Height (m) of the first plywood shelf over the back counter; the roaster stays under it. */
export const BACK_SHELF_Y = 2.3;
/** The Meshy roaster (public/models/meshy/espresso-lab/, shipped 1 x 0.543 x
 * 1.13 m) fitted to 0.9 m wide so it is shallower than the counter top. It
 * stands inside the back counter's blocker, so it needs none of its own. */
// Shipped size in meters; scaling by one factor keeps its proportions.
const ROASTER_SHIPPED = { width: 1, depth: 0.543, height: 1.13 };
const ROASTER_SCALE = 0.9 / ROASTER_SHIPPED.width;
/** Where the counter roaster stands (center x, z) and its fitted size, meters. */
export const COUNTER_ROASTER = {
  at: vec2(1, (BACK_COUNTER.z0 + BACK_COUNTER.z1) / 2),
  fit: {
    width: ROASTER_SHIPPED.width * ROASTER_SCALE,
    depth: ROASTER_SHIPPED.depth * ROASTER_SCALE,
    height: ROASTER_SHIPPED.height * ROASTER_SCALE,
  },
} as const;

/** The roaster in the back right corner, on its green-coffee pallet. */
export const ROASTER = { x0: 4.9, x1: 6.9, z0: -5.9, z1: -3.9 } as const;
/** The window bar along the east wall and the stools tucked under it. */
export const WINDOW_BAR = { x0: 6.2, x1: 7, z0: -2.4, z1: 3.4 } as const;

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(COUNTER.x0, COUNTER.z0, COUNTER.x1, COUNTER.z1),
  // the back counter under the shelves
  box(BACK_COUNTER.x0, BACK_COUNTER.z0, BACK_COUNTER.x1, BACK_COUNTER.z1),
  ...TABLES.map(([x, z]) => box(x - 0.4, z - 0.4, x + 0.4, z + 0.4)),
  box(ROASTER.x0, ROASTER.z0, ROASTER.x1, ROASTER.z1),
  box(WINDOW_BAR.x0, WINDOW_BAR.z0, WINDOW_BAR.x1, WINDOW_BAR.z1),
];
