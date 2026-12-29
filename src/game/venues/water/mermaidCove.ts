// Mermaid Cove, through a gate on Shore Boulevard: a crescent of sand
// round a moonlit lagoon (to -z), rocks where the mermaids sit and swim,
// the sea cave's arch beyond, and four singing shells at the water's edge
// for Siren Song. One layout, shared by the room's floor (rooms.ts), its
// seats and the client's scene.
import type { Vec2 } from "../../core/walk.ts";

/** The walkable crescent of sand (room-local meters); the lagoon is beyond it
 * toward -z. */
export const SAND = { x0: -10, x1: 10, z0: 2, z1: 9 } as const;
/** The lagoon's surface, just under the sand. */
export const WATER_Y = -0.05;
/** The singing shells along the waterline, one per note. */
export const SHELL_SPOTS: readonly Vec2[] = [-4.5, -1.5, 1.5, 4.5].map(
  (x): Vec2 => [x, 2.7],
);
/** Driftwood logs up the beach to sit on, facing the lagoon. */
export const LOG_SEATS: readonly Vec2[] = [-7.6, -6.8, 6.8, 7.6].map(
  (x): Vec2 => [x, 6.2],
);
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 7.6];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 8.7];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const COVE_DOOR = {
  position: [172, 244.4] as const,
  landing: [172, 247.6] as const,
};

/** The Meshy decor: where each model stands (`at` x, z; `yaw` and uniform
 * `scale`). The gate has a separate blocker for each foot so the exit stays
 * walkable. */
export const COVE_DECOR = {
  gate: { at: [0, 8.5], yaw: Math.PI, scale: 0.78 },
  throne: { at: [-4.8, 5.1], yaw: 0.35, scale: 0.85 },
  fountain: { at: [6, 3.65], yaw: -0.4, scale: 0.45 },
  lamps: [
    { at: [-2.45, 7.55], yaw: 0, scale: 0.65 },
    { at: [2.45, 7.55], yaw: 0, scale: 0.65 },
  ],
} as const;

/** A rectangle polygon round `at` of the given half sizes (meters). */
function footprint(
  [x, z]: Vec2,
  halfWidth: number,
  halfDepth: number,
): readonly Vec2[] {
  return [
    [x - halfWidth, z - halfDepth],
    [x + halfWidth, z - halfDepth],
    [x + halfWidth, z + halfDepth],
    [x - halfWidth, z + halfDepth],
  ];
}

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS = [
  footprint(COVE_DECOR.throne.at, 0.9, 0.72),
  footprint(COVE_DECOR.fountain.at, 1.04, 1.04),
  ...[-1.25, 1.25].map((dx) =>
    footprint([COVE_DECOR.gate.at[0] + dx, COVE_DECOR.gate.at[1]], 0.44, 0.32),
  ),
  ...COVE_DECOR.lamps.map(({ at }) => footprint(at, 0.15, 0.11)),
];

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = [
  [SAND.x0, SAND.z0],
  [SAND.x1, SAND.z0],
  [SAND.x1, SAND.z1],
  [SAND.x0, SAND.z1],
];

/**
 * The lagoon's rocks: two long, flat-topped ones the mermaids lounge on
 * (`yaw` turns rock and mermaid together, her tail along the rock) and two
 * plain boulders. `r` is the footprint's radius, for keeping swimmers clear.
 */
export const COVE_ROCKS = [
  { x: -7, z: -3.5, yaw: -2.05, r: 2.9, lounge: true },
  { x: 5.5, z: -6.5, yaw: -2.5, r: 2.9, lounge: true },
  { x: -6.5, z: -10, yaw: 0.6, r: 1.1, lounge: false },
  { x: 9.5, z: -1.5, yaw: 2.2, r: 0.9, lounge: false },
] as const;

/** A swim loop round the lagoon: an ellipse, `rate` radians a second. */
export type SwimLoop = {
  center: Vec2;
  radii: Vec2;
  rate: number;
  /** Where on the ellipse she starts, in radians. */
  phase: number;
};

/** Two loops at the waterline, one near the beach and one out by the cave;
 * a negative rate swims the other way round. About 0.8 m/s each. */
export const SWIM_LOOPS: readonly SwimLoop[] = [
  { center: [0.5, -3], radii: [2.4, 1.2], rate: 0.42, phase: 0 },
  { center: [-0.5, -10.2], radii: [3, 1.4], rate: -0.33, phase: 2 },
];

/** Where the singer rises to sing Siren Song, in the shallows off the shells. */
export const SINGER_SPOT: Vec2 = [0, 0.4];

/** A swimmer's place on the lagoon and the way she faces. */
export type SwimPose = { x: number; z: number; yaw: number };

/**
 * Where a mermaid on `loop` is `t` seconds in, and the yaw that turns her
 * nose (the model's -z) along the path. Writes into `out` (a frame loop
 * passes the same one every frame) and returns it.
 */
export function swimPose(
  loop: SwimLoop,
  t: number,
  out: SwimPose = { x: 0, z: 0, yaw: 0 },
): SwimPose {
  const a = loop.phase + loop.rate * t;
  const [rx, rz] = loop.radii;
  // the velocity's direction; its sign follows the rate
  const vx = -rx * Math.sin(a) * Math.sign(loop.rate);
  const vz = rz * Math.cos(a) * Math.sign(loop.rate);
  out.x = loop.center[0] + rx * Math.cos(a);
  out.z = loop.center[1] + rz * Math.sin(a);
  out.yaw = Math.atan2(-vx, -vz);
  return out;
}
