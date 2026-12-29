// Lagoon Links: a mini golf course on Beachside's sand, through the gate on
// Shore Boulevard. Three holes side by side, tees towards the gate; a
// concourse along the front with a bench and the starter's hut. One layout,
// shared by the room's floor and blockers (rooms.ts), its seats and the
// client's scene.
import { HOLES, type Vec2 } from "../../minigames/minigolf.ts";

/** Where each hole's origin (its tee) sits in the room: x per hole, and one
 * shared z (TEE_Z). Hole space is minigames/minigolf.ts's. */
export const HOLE_XS: readonly number[] = [-7, -1.5, 5.5];
export const TEE_Z = 3.5;

/** A point on hole `i` (hole space) in the room. */
export function holeToRoom(i: number, [x, z]: Vec2): Vec2 {
  return [HOLE_XS[i] + x, TEE_Z + z];
}

/** The room's walkable extent in room-local meters (x east, z south). */
export const FLOOR_BOUNDS = { x0: -10, x1: 9, z0: -7, z1: 9 } as const;

/** A bench on the concourse facing the course, two seats. */
export const BENCH: Vec2 = [-6, 6.8];
/** The bench's two seats, 1 m apart. */
export const BENCH_SEATS: readonly Vec2[] = [
  [BENCH[0] - 0.5, BENCH[1]],
  [BENCH[0] + 0.5, BENCH[1]],
];
/** The starter's hut, where you pick up a putter. */
export const HUT = { x0: 5, x1: 8, z0: 6.2, z1: 8.6 } as const;

/** The decorative windmill between the first two greens, and the scorecard
 * post by the hut: both stand clear of every green. */
export const WINDMILL = { x0: -4.9, x1: -3.5, z0: -3.7, z1: -2.3 } as const;
export const SCORE_POST = { x0: 3.8, x1: 4.2, z0: 7.2, z1: 7.6 } as const;

/**
 * The Meshy black-pearl shell (1.3 x 1.0 m, 1.36 m tall, mouth to the
 * concourse), set between the second green's tee and the scorecard, well off
 * every ball path. `halfX` and `halfZ` are its solid footprint around
 * (`x`, `z`): the shell's widest reach, which the body also meets, so
 * BLOCKERS and the model are fitted from the same numbers.
 */
export const PEARL_SHELL = {
  x: 2.7,
  z: 5.4,
  width: 1.3,
  depth: 1.02,
  height: 1.36,
  halfX: 0.62,
  halfZ: 0.5,
} as const;

/** The Meshy copper shell cup on the scorecard: it stands on the card's top
 * edge (`y`, from the post's card in build.ts), over the solid post. */
export const SCORE_CUP = {
  x: (SCORE_POST.x0 + SCORE_POST.x1) / 2,
  y: 1.375,
  z: (SCORE_POST.z0 + SCORE_POST.z1) / 2 - 0.04,
  width: 0.3,
  depth: 0.22,
  height: 0.42,
} as const;

/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 8.6];
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 7.4];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const LINKS_DOOR = {
  position: [-128, 244.4] as const,
  landing: [-128, 247.6] as const,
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

/** Each green, as boxes round its walls (the dogleg's two legs separately),
 * a little wide for the curbs; the bench's back; the hut. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  // a hole with four walls is one box; any other (the dogleg) is two legs,
  // listed here in hole space
  ...HOLES.flatMap((hole, i) => {
    const legs: Vec2[][] =
      hole.walls.length === 4
        ? [hole.walls.slice()]
        : [box(-0.75, -6, 0.75, 0.6), box(0.75, -6, 3.4, -4.4)];
    return legs.map((leg) => {
      const xs = leg.map(([x]) => x);
      const zs = leg.map(([, z]) => z);
      const [x0, z0] = holeToRoom(i, [Math.min(...xs), Math.min(...zs)]);
      const [x1, z1] = holeToRoom(i, [Math.max(...xs), Math.max(...zs)]);
      return box(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1);
    });
  }),
  box(BENCH[0] - 0.9, BENCH[1] + 0.15, BENCH[0] + 0.9, BENCH[1] + 0.35),
  box(HUT.x0, HUT.z0, HUT.x1, HUT.z1),
  box(WINDMILL.x0, WINDMILL.z0, WINDMILL.x1, WINDMILL.z1),
  box(SCORE_POST.x0, SCORE_POST.z0, SCORE_POST.x1, SCORE_POST.z1),
  box(
    PEARL_SHELL.x - PEARL_SHELL.halfX,
    PEARL_SHELL.z - PEARL_SHELL.halfZ,
    PEARL_SHELL.x + PEARL_SHELL.halfX,
    PEARL_SHELL.z + PEARL_SHELL.halfZ,
  ),
];
