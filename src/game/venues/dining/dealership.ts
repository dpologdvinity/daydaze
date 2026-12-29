// Daydaze Motors on Park Avenue: a glass showroom with every road car on a
// turntable in two rows, an aisle between them and a sales desk by the door.
// One layout, shared by the room's floor and blockers (rooms.ts) and the
// client's scene and panel.
import { STARTER } from "./garage.ts";
import { ROAD_CARS } from "../../driving/roster.ts";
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
export const BOUNDS = { x0: -12, x1: 12, z0: -9, z1: 8 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 6.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 7.6];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const MOTORS_DOOR = {
  position: [430, -245.5] as const,
  landing: [430, -249.5] as const,
};

/** The cars for sale (all but the starter), each on its turntable: six
 * along the back, the rest along the front, noses towards the aisle. */
export const DISPLAY: readonly { id: string; at: Vec2 }[] = ROAD_CARS.filter(
  (c) => c.id !== STARTER,
).map((c, i) => {
  const back = i < 6;
  const k = back ? i : i - 6;
  const per = back ? 6 : 5;
  return {
    id: c.id,
    at: [(k - (per - 1) / 2) * 3.6, back ? -6 : 1.5],
  };
});

/** A turntable's half size: a long car fits on it. */
export const TABLE: Vec2 = [1.3, 2.8];

/** Two showpieces that are not for sale, each on its own plinth in a
 * side corner, noses toward the aisle: a saloon on the left and a concept car
 * on the right (public/models/showroom/, art/showroom/). They wear made-up
 * names; the downloads' own names live in the credits. */
export const SHOWPIECES: readonly {
  id: "saloon" | "concept";
  /** The name on the placard. */
  name: string;
  at: Vec2;
  /** Which wall (side) the placard hangs on: -1 left, 1 right. */
  side: -1 | 1;
}[] = [
  { id: "saloon", name: "AURELIA GRAND SALOON", at: [-10.6, 1.5], side: -1 },
  { id: "concept", name: "COMET ZERO", at: [10.6, 0], side: 1 },
];

/** A showpiece plinth's half size (x, z): a 5 m car fits with a hand to spare. */
export const PLINTH: Vec2 = [1.1, 2.7];

/** The sales desk by the door (room-local meters) and where the salesperson
 * stands behind it. */
export const DESK = { x0: 8.6, z0: 4.4, x1: 11.4, z1: 5.6 } as const;
export const SALES: Vec2 = [10, 3.7];

/** The coffee counter along the west wall, by the waiting table. */
export const COFFEE = { x0: -12, x1: -11.35, z0: 5.3, z1: 7.1 } as const;
export const WAIT_TABLE: Vec2 = [-9.4, 6.5];
/** Plastic chairs: two facing the sales desk (a gap between them lets you
 * step up to it) and two round the waiting table. `yaw` turns each to face
 * its table or desk. */
export const CHAIRS: readonly { at: Vec2; yaw: number }[] = [
  { at: [DESK.x0 + 0.5, DESK.z1 + 0.75], yaw: Math.PI },
  { at: [DESK.x1 - 0.5, DESK.z1 + 0.75], yaw: Math.PI },
  { at: [WAIT_TABLE[0] - 0.75, WAIT_TABLE[1]], yaw: Math.PI / 2 },
  { at: [WAIT_TABLE[0] + 0.75, WAIT_TABLE[1]], yaw: -Math.PI / 2 },
];

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  ...DISPLAY.map(({ at: [x, z] }) =>
    box(x - TABLE[0], z - TABLE[1], x + TABLE[0], z + TABLE[1]),
  ),
  ...SHOWPIECES.map(({ at: [x, z] }) =>
    box(x - PLINTH[0], z - PLINTH[1], x + PLINTH[0], z + PLINTH[1]),
  ),
  box(DESK.x0, DESK.z0, DESK.x1, DESK.z1),
  box(COFFEE.x0, COFFEE.z0, COFFEE.x1, COFFEE.z1),
  box(
    WAIT_TABLE[0] - 0.4,
    WAIT_TABLE[1] - 0.4,
    WAIT_TABLE[0] + 0.4,
    WAIT_TABLE[1] + 0.4,
  ),
  ...CHAIRS.map(({ at: [x, z] }) =>
    box(x - 0.25, z - 0.25, x + 0.25, z + 0.25),
  ),
];
