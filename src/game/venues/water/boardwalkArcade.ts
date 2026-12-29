// The Boardwalk Arcade on Shore Boulevard: carpet with neon confetti, three
// Skee-Ball lanes along the back (the middle one is the player's;
// skeeBall.ts), a claw machine, a row of pinball tables and the prize
// counter by the door. One layout, shared by the room's floor and blockers
// (rooms.ts) and the client's scene.
import { ROOM_MACHINES, machineBox } from "../../economy/vending.ts";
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
export const ARCADE_DOOR = {
  position: [96, 244.5] as const,
  landing: [96, 247.6] as const,
};

/** The Skee-Ball lanes: their centers along x; each is `LANE.width` wide and
 * runs from `LANE.z0` (the back) to `LANE.z1` (the foul line). */
export const LANES: readonly number[] = [-2.4, 0, 2.4];
export const LANE = { width: 1.6, z0: -6.8, z1: -1.6 } as const;
/** The claw machine, the pinball row (x centers; each 0.9 m wide between
 * PINBALL_Z.z0 and z1) and the prize counter. */
export const CLAW = { x0: -8.6, x1: -7.2, z0: -3, z1: -1.6 } as const;
export const PINBALLS: readonly number[] = [-6.4, -4.8];
export const PINBALL_Z = { z0: 1.4, z1: 2.8 } as const;
export const COUNTER = { x0: 5.6, x1: 8.6, z0: 1.6, z1: 2.6 } as const;
/** Where the Blacklight Roll trophy stands: on the glass case, at the counter's
 * lane end (`y` is the case's top). It sits inside COUNTER's footprint, which
 * BLOCKERS keep solid, so it needs no blocker of its own. */
export const TROPHY_SPOT = { x: 6.05, z: 2.1, y: 1.2 } as const;
/** The attendant stands behind the counter. */
export const ATTENDANT: Vec2 = [7.1, 1];
/** The prize shelves behind the attendant (a box, room-local meters). */
export const SHELVES = { x0: 5.6, x1: 8.6, z0: -0.3, z1: 0.2 } as const;

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  ...LANES.map((x) =>
    box(x - LANE.width / 2, LANE.z0, x + LANE.width / 2, LANE.z1),
  ),
  box(CLAW.x0, CLAW.z0, CLAW.x1, CLAW.z1),
  ...PINBALLS.map((x) => box(x - 0.45, PINBALL_Z.z0, x + 0.45, PINBALL_Z.z1)),
  box(COUNTER.x0, COUNTER.z0, COUNTER.x1, COUNTER.z1),
  box(SHELVES.x0, SHELVES.z0, SHELVES.x1, SHELVES.z1),
  ...ROOM_MACHINES["boardwalk-arcade"].map(machineBox),
];
