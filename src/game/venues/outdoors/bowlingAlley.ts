// Glow Bowl: a cosmic bowling alley at the back of Suburbia's strip mall.
// Four lanes run away from the concourse (towards -z); you bowl on one of
// them. One layout, shared by the room's floor and blockers (rooms.ts), its
// seats and the client's scene.
import { HEADPIN_Z, PIT_Z } from "../../minigames/bowling.ts";
import type { Vec2 } from "../../core/walk.ts";

/** Lane centers across the room; PLAY_LANE is the one you bowl on. */
export const LANE_XS: readonly number[] = [-3.3, -1.1, 1.1, 3.3];
/** Index into LANE_XS of the lane the bowling minigame uses. */
export const PLAY_LANE = 2;
/** The foul line, where the lanes meet the concourse. */
export const FOUL_Z = 2;
/** Room z of the head pin and of the end of the pit (the lanes run toward -z
 * from the foul line; distances come from minigames/bowling.ts). */
export const PINS_Z = FOUL_Z - HEADPIN_Z;
export const PIT_END_Z = FOUL_Z - PIT_Z;

/** A point in lane space ([x across, z down the lane]) in the room. */
export function laneToRoom(lane: number, [x, z]: Vec2): Vec2 {
  return [LANE_XS[lane] + x, FOUL_Z - z];
}

/** The concourse you walk on: from the approaches back to the shoe counter. */
export const FLOOR_BOUNDS = { x0: -5.8, x1: 5.8, z0: 2.4, z1: 10 } as const;

/** Backless benches behind the approaches, two seats each (0.9 m either side
 * of a bench's x): you step over from the concourse and sit facing the lanes. */
export const BENCH_Z = 5.2;
export const BENCH_XS: readonly number[] = [-2.2, 2.2];
export const BENCH_SEATS: readonly Vec2[] = BENCH_XS.flatMap((x) =>
  [-0.45, 0.45].map((dx): Vec2 => [x + dx, BENCH_Z]),
);

/** The shoe counter by the door. */
export const COUNTER = { x0: 3.6, x1: 5.8, z0: 7.6, z1: 8.4 } as const;

/** The trophy display on the concourse: a square plinth, x and z at its
 * center, `half` its half-width. The client builds the plinth from this and
 * BLOCKERS use the same footprint, so the two cannot drift apart. */
export const TROPHY_DISPLAY = { x: 2.1, z: 9, half: 0.4 } as const;

/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [-4.6, 9.6];
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [-4.6, 8.4];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const BOWLING_DOOR = {
  position: [-282, -247.5] as const,
  landing: [-282, -251.5] as const,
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
  // the benches: thin, so both sides stay a body's width clear to walk
  ...BENCH_XS.map((x) => box(x - 0.9, BENCH_Z - 0.1, x + 0.9, BENCH_Z + 0.1)),
  box(COUNTER.x0, COUNTER.z0, COUNTER.x1, COUNTER.z1),
  box(
    TROPHY_DISPLAY.x - TROPHY_DISPLAY.half,
    TROPHY_DISPLAY.z - TROPHY_DISPLAY.half,
    TROPHY_DISPLAY.x + TROPHY_DISPLAY.half,
    TROPHY_DISPLAY.z + TROPHY_DISPLAY.half,
  ),
];
