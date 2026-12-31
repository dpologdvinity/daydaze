// The Starlite Roller Disco: a roller rink on Beachside's west end. An oval
// of maple floor inside a low rail (with gaps to skate on and off), the
// rental counter and benches outside it, the DJ booth at the north end.
// One layout, shared by the room's floor (rooms.ts), its seats and the
// client's scene.
import type { Vec2 } from "../../core/walk.ts";

/** The room's walkable extent in room-local meters (x east, z south). */
export const FLOOR_BOUNDS = { x0: -11, x1: 11, z0: -8, z1: 7.6 } as const;
/** The rink: an ellipse inside the rail, centered (x, z) with radii rx, rz
 * (meters). It is open floor, so it adds no blocker. */
export const RINK = { x: 0, z: -0.6, rx: 8.4, rz: 5 } as const;
/** The rental counter on the west wall, its clerk in front. */
export const COUNTER = { x0: -11, x1: -10, z0: 3, z1: 6.6 } as const;
/** Where the rental clerk stands in front of the counter. */
export const RENTAL: Vec2 = [-9.4, 4.8];
/** Benches along the south wall, facing the rink. */
export const BENCH_Z = 6.8;
/** Four bench seats along the south wall. */
export const BENCH_SEATS: readonly Vec2[] = [3, 4, 6, 7].map((x): Vec2 => [
  x,
  BENCH_Z,
]);
/** The DJ booth's spot at the north end; its blocker runs from the north wall
 * to 0.5 m south of this point, 2.4 m wide. */
export const DJ: Vec2 = [0, -7.2];
/** The lockers down the west wall north of the counter, the arcade corner
 * at the north-east and the snack bar along the east wall. */
export const LOCKERS = { x0: -11, x1: -10.5, z0: -6.8, z1: -1.4 } as const;
export const ARCADE = { x0: 10.1, x1: 11, z0: -7.4, z1: -3 } as const;
export const SNACK = { x0: 10.1, x1: 11, z0: 0.8, z1: 4.8 } as const;

/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [-2, 7.2];
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [-2, 6.1];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const RINK_DOOR = {
  position: [-422, 244.4] as const,
  landing: [-422, 247.6] as const,
};
/** The rink's lot on the boulevard, in city
 * coordinates (meters). */
export const RINK_LOT = { x0: -440, x1: -404, z0: 206, z1: 243 } as const;
/** The skatepark's gate lot next door. */
export const SKATEPARK_LOT = { x0: -398, x1: -344, z0: 206, z1: 243 } as const;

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
  box(COUNTER.x0, COUNTER.z0, COUNTER.x1, COUNTER.z1),
  box(DJ[0] - 1.2, FLOOR_BOUNDS.z0, DJ[0] + 1.2, DJ[1] + 0.5),
  ...[LOCKERS, ARCADE, SNACK].map((f) => box(f.x0, f.z0, f.x1, f.z1)),
];
