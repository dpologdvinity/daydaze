// Little Manila plaza and performance nook (issue #1024, spec:
// docs/specs/2026-12-27-little-manila-plaza.md): the heritage gathering
// square on the south side of Main Avenue east of HALO-HALO, opening directly
// off the sidewalk. Pure data and math (no React or three.js): layout.ts adds
// its paved ground surface and pole solids, dressing.ts folds in its benches
// and tropical greenery (so CityFurniture instances them, CITY_SOLIDS collides
// them, and CITY_SEATS makes the benches sittable), and
// src/client/city/events/LittleManilaPlaza.tsx draws the inlaid paving,
// curbs, festival string lights, night glow pools, and acoustic stage props.
import type { Vec2 } from "../../core/walk.ts";
import type { FurnitureSpot } from "../street/furniture.ts";

/** Plaza paving bounds in city meters, flush with the south avenue sidewalk (z = 11). */
export const LITTLE_MANILA_PLAZA = {
  x0: -216,
  x1: -193,
  z0: 11,
  z1: 38,
} as const;

/** Rendered top height of the plaza paving (matches `SIDEWALK_HEIGHT` in `ground.ts`). */
export const PLAZA_Y = 0.14;

/** Center of the plaza lot, for streaming distance checks. */
export const PLAZA_CENTER: Vec2 = [
  (LITTLE_MANILA_PLAZA.x0 + LITTLE_MANILA_PLAZA.x1) / 2,
  (LITTLE_MANILA_PLAZA.z0 + LITTLE_MANILA_PLAZA.z1) / 2,
];

/** Center (x, z) and radius `r` (all meters) of the performance nook under the mango-leaf bandstand. */
export const PLAZA_NOOK = { x: -204, z: 29, r: 3.1 } as const;

/** Position of the capiz luminaire beside the gathering forecourt. */
export const PLAZA_LUMINAIRE_AT: Vec2 = [-209.5, 20.5];

/** Streaming draw reach (m) from the plaza center per tier. */
export const PLAZA_REACH = { low: 70, high: 120 } as const;

/** Low decorative border curb dimensions (m), open along the north avenue edge. */
export const PLAZA_CURB = { width: 0.32, height: 0.14 } as const;

/** Yaw (rad) turning local +z from `from` to face `to`. */
const yawToward = (from: Vec2, to: Vec2): number =>
  Math.atan2(to[0] - from[0], to[1] - from[1]);

const NOOK_TARGET: Vec2 = [PLAZA_NOOK.x, PLAZA_NOOK.z];

/**
 * Instanced seating and tropical greenery on the plaza paving (folded into
 * `FURNITURE` in `street/dressing.ts`). Every piece sits at `y = PLAZA_Y`
 * because `CityFurniture.tsx` honors explicit `y` over its default 0.
 */
export const PLAZA_FURNITURE: readonly FurnitureSpot[] = [
  // Three benches framing the forecourt and angled toward the bandstand nook.
  {
    kind: "bench",
    x: -211.0,
    z: 25.0,
    y: PLAZA_Y,
    yaw: yawToward([-211.0, 25.0], NOOK_TARGET),
    scale: 1,
  },
  {
    kind: "bench",
    x: -197.0,
    z: 25.0,
    y: PLAZA_Y,
    yaw: yawToward([-197.0, 25.0], NOOK_TARGET),
    scale: 1,
  },
  {
    kind: "bench",
    x: -196.8,
    z: 19.5,
    y: PLAZA_Y,
    yaw: yawToward([-196.8, 19.5], NOOK_TARGET),
    scale: 1,
  },
  // Planters framing the side borders and behind the performance nook.
  { kind: "planter", x: -213.6, z: 22.0, y: PLAZA_Y, yaw: 0, scale: 1 },
  { kind: "planter", x: -213.6, z: 29.0, y: PLAZA_Y, yaw: 0, scale: 1 },
  { kind: "planter", x: -195.2, z: 29.0, y: PLAZA_Y, yaw: 0, scale: 1 },
  { kind: "planter", x: -204.0, z: 35.6, y: PLAZA_Y, yaw: 0, scale: 1 },
  // Flower boxes tucked behind the bandstand along the back border.
  { kind: "flower-box", x: -208.5, z: 36.1, y: PLAZA_Y, yaw: 0, scale: 1 },
  { kind: "flower-box", x: -199.5, z: 36.1, y: PLAZA_Y, yaw: 0, scale: 1 },
  // Four palms anchoring the corners for a warm heritage skyline.
  { kind: "palm-2", x: -213.8, z: 15.8, y: PLAZA_Y, yaw: 0.4, scale: 1 },
  { kind: "palm-2", x: -195.2, z: 15.8, y: PLAZA_Y, yaw: -0.6, scale: 1 },
  { kind: "palm", x: -213.4, z: 34.6, y: PLAZA_Y, yaw: 1.2, scale: 1 },
  { kind: "palm", x: -195.4, z: 34.6, y: PLAZA_Y, yaw: -1.1, scale: 1 },
];

/** Perimeter lantern-string pole positions (city meters), keeping corners clear. */
export const PLAZA_POLES: readonly Vec2[] = [
  [-212.5, 16.5],
  [-196.5, 16.5],
  [-212.0, 33.8],
  [-196.5, 33.8],
];

/** Half-width of each slim bronze string-light pole blocker (m). */
export const PLAZA_POLE_HALF = 0.1;
/** Height of the string-light poles above the plaza paving (m). */
export const PLAZA_POLE_HEIGHT = 4.6;

/** Solid footprints for the four perimeter string-light poles. */
export const PLAZA_POLE_BLOCKERS: readonly (readonly Vec2[])[] =
  PLAZA_POLES.map(([x, z]) => [
    [x - PLAZA_POLE_HALF, z - PLAZA_POLE_HALF],
    [x + PLAZA_POLE_HALF, z - PLAZA_POLE_HALF],
    [x + PLAZA_POLE_HALF, z + PLAZA_POLE_HALF],
    [x - PLAZA_POLE_HALF, z + PLAZA_POLE_HALF],
  ]);

/** One overhead festival string connecting two corner poles. `y` is the
 * height of both ends in meters; `sag` is how far (m) it dips at the middle. */
export type PlazaString = {
  from: Vec2;
  to: Vec2;
  y: number;
  sag: number;
};

/** String height (m, below the 4.6 m pole tops) and mid-span dip (m). */
const STRING_Y = PLAZA_Y + 4.35;
const STRING_SAG = 0.65;

/** Perimeter festival strings framing the plaza clear of the bandstand canopy. */
export const PLAZA_STRINGS: readonly PlazaString[] = [
  { from: PLAZA_POLES[0], to: PLAZA_POLES[1], y: STRING_Y, sag: STRING_SAG },
  { from: PLAZA_POLES[0], to: PLAZA_POLES[2], y: STRING_Y, sag: STRING_SAG },
  { from: PLAZA_POLES[1], to: PLAZA_POLES[3], y: STRING_Y, sag: STRING_SAG },
  { from: PLAZA_POLES[2], to: PLAZA_POLES[3], y: STRING_Y, sag: STRING_SAG },
];

/** One hanging capiz lantern along a perimeter string: world position in
 * meters and a sway phase offset in radians. */
export type PlazaLantern = {
  x: number;
  y: number;
  z: number;
  phase: number;
};

/** Target meters between lanterns along a string. */
const LANTERN_GAP = 2.2;

/** Deterministically spaced capiz lanterns hanging along the perimeter
 * strings (none on the poles themselves); each hangs lower where the string sags. */
export const PLAZA_LANTERNS: readonly PlazaLantern[] = PLAZA_STRINGS.flatMap(
  (s, si) => {
    const length = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
    const n = Math.max(1, Math.round(length / LANTERN_GAP));
    return Array.from({ length: n - 1 }, (_, k): PlazaLantern => {
      const t = (k + 1) / n;
      return {
        x: s.from[0] + (s.to[0] - s.from[0]) * t,
        y: s.y - s.sag * 4 * t * (1 - t),
        z: s.from[1] + (s.to[1] - s.from[1]) * t,
        phase: (si * 7 + k * 1.3) % (Math.PI * 2),
      };
    });
  },
);

/** Acoustic stage prop parked neatly along the back arc of the bandstand nook. */
export type StageProp = {
  kind: "drum" | "stand";
  /** World [x, z] in meters. */
  at: Vec2;
  /** Radians; 0 faces +z (south), PI faces north (same convention as `yawToward`). */
  yaw: number;
  scale: number;
};

/** Stage dressing referencing `BandShell.tsx`, leaving the front bay and center open. */
export const PLAZA_STAGE_PROPS: readonly StageProp[] = [
  { kind: "drum", at: [PLAZA_NOOK.x, PLAZA_NOOK.z + 1.55], yaw: 0, scale: 1 },
  {
    kind: "stand",
    at: [PLAZA_NOOK.x - 0.85, PLAZA_NOOK.z + 1.1],
    yaw: Math.PI,
    scale: 1,
  },
  {
    kind: "stand",
    at: [PLAZA_NOOK.x + 0.85, PLAZA_NOOK.z + 1.1],
    yaw: Math.PI,
    scale: 1,
  },
];

/** Distance (m) from (x, z) to the center of the Little Manila plaza. */
export const plazaDistance = (x: number, z: number): number =>
  Math.hypot(x - PLAZA_CENTER[0], z - PLAZA_CENTER[1]);

/** True when (x, z) is within the plaza's streamed draw reach for `tier`. */
export const plazaNear = (
  x: number,
  z: number,
  tier: "low" | "high" = "high",
): boolean => plazaDistance(x, z) <= PLAZA_REACH[tier];
