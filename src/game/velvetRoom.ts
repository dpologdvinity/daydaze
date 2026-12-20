// The Velvet Room's Meshy decor, measured in meters in room coordinates: the
// scalloped bar and the stools along its curve, the moon crown over the dance
// floor with its solid footprint, and the crescent banquette against the east
// wall. One layout, shared by the room's blockers (rooms.ts), its seats and the
// client's scene (src/client/rooms/VelvetRoom.tsx, velvet/).
import type { Vec2 } from "./walk.ts";

/** A model's native bounding box in meters: width (x), height (y), depth (z). */
export type ModelSize = { w: number; h: number; d: number };

/** The archived GLBs' measured sizes (art/velvet-room/README.md). */
export const BAR_MODEL: ModelSize = { w: 4, h: 1.301, d: 1.358 };
export const CROWN_MODEL: ModelSize = { w: 5, h: 4.769, d: 0.393 };
export const BANQUETTE_MODEL: ModelSize = { w: 3.2, h: 1.082, d: 2.082 };

/** The wall the bar stands against, and where its counter front reaches. */
export const COUNTER_FRONT_Z = -4.39;
/** The bar is drawn at this scale: a 1.12 m counter, the height of the old one. */
export const BAR_SCALE = 0.86;
export const BAR_X = -0.8;

/**
 * The scalloped bar's front edge, z in the model's own frame at distance `u`
 * from its middle (+z is the front the patrons face). Measured from the mesh
 * every 0.25 m; it falls away to the curved ends.
 */
const FRONT_PROFILE: readonly (readonly [u: number, z: number])[] = [
  [0, 0.679],
  [0.25, 0.667],
  [0.5, 0.626],
  [0.75, 0.557],
  [1, 0.478],
  [1.25, 0.375],
  [1.5, 0.21],
  [1.75, 0],
  [2, -0.29],
];

/** The model's origin: its front at the middle meets the counter front. */
export const BAR_Z = COUNTER_FRONT_Z - 0.679 * BAR_SCALE;

/** World z of the bar's front edge at world x, or null past its ends. */
export function barFrontZ(x: number): number | null {
  const u = Math.abs(x - BAR_X) / BAR_SCALE;
  const last = FRONT_PROFILE[FRONT_PROFILE.length - 1];
  if (!last || u > last[0]) return null;
  for (let i = 1; i < FRONT_PROFILE.length; i++) {
    const hi = FRONT_PROFILE[i];
    const lo = FRONT_PROFILE[i - 1];
    if (!hi || !lo || u > hi[0]) continue;
    const t = (u - lo[0]) / (hi[0] - lo[0]);
    return BAR_Z + (lo[1] + (hi[1] - lo[1]) * t) * BAR_SCALE;
  }
  return null;
}

/** The bar stools' x, 0.6 m apart along the curve, and the seats' shared z. */
export const STOOL_XS: readonly number[] = [-2, -1.4, -0.8, -0.2, 0.4];
export const STOOL_Z = -4.05;

/** The moon crown: a 3.15 m arch standing on the dance floor's north edge,
 * centered on the dance floor (x = DANCE.x in the client's velvet/layout.ts). */
export const CROWN_SCALE = 0.66;
export const CROWN_AT: Vec2 = [-2.4, -0.45];

function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/**
 * Where each crescent of the crown stands, in the model's own x from its
 * middle: from the outer edge at head height in to the tip that curls down
 * near the floor (measured from the mesh). The tips are only CROWN_TIP_GAP
 * apart, narrower than the player, so the crown is a wall to walk around.
 */
export const CROWN_CRESCENTS = {
  left: [-2.5, -0.18],
  right: [0.46, 2.5],
} as const;
export const CROWN_TIP_GAP =
  (CROWN_CRESCENTS.right[0] - CROWN_CRESCENTS.left[1]) * CROWN_SCALE;

/** The crown's two crescent footprints, at the scale and place it is drawn. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  CROWN_CRESCENTS.left,
  CROWN_CRESCENTS.right,
].map(([x0, x1]) =>
  box(
    CROWN_AT[0] + x0 * CROWN_SCALE,
    CROWN_AT[1] - (CROWN_MODEL.d * CROWN_SCALE) / 2,
    CROWN_AT[0] + x1 * CROWN_SCALE,
    CROWN_AT[1] + (CROWN_MODEL.d * CROWN_SCALE) / 2,
  ),
);

/** The banquette's center: its back against the east wall, opening west. */
export const BANQUETTE_AT: Vec2 = [4.85, 0.7];
export const BANQUETTE_YAW = -Math.PI / 2;
