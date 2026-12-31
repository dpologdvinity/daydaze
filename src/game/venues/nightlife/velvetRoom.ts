// The Velvet Room's Meshy decor, measured in meters in room coordinates: the
// scalloped bar and the stools along its curve, the moon crown over the dance
// floor with its solid footprint, and the crescent banquette against the east
// wall. One layout, shared by the room's blockers (rooms.ts), its seats and the
// client's scene (src/client/rooms/nightlife/VelvetRoom.tsx, velvet/).
import type { Vec2 } from "../../core/walk.ts";
import { byTier, type ContentTier } from "../../core/age.ts";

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
/** The bar's middle along x (room-local meters). */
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

/**
 * The moon crown hangs flat over the dance floor like a halo, tufted face up to
 * the room's high camera, so the floor stays open and its underside clears every head. It is 0.66 scale:
 * 3.3 m across and 3.15 m deep, centered on the dance floor (x and z of DANCE
 * in the client's velvet/layout.ts), its middle CROWN_Y up under the 3.5 m ceiling.
 */
export const CROWN_SCALE = 0.66;
export const CROWN_AT: Vec2 = [-2.4, 1.5];
export const CROWN_Y = 3.05;
/** The crown's underside, in meters: above a tall player's head. */
export const CROWN_CLEARANCE = CROWN_Y - (CROWN_MODEL.d * CROWN_SCALE) / 2;

/** The banquette's center: its back against the east wall, opening west. */
export const BANQUETTE_AT: Vec2 = [4.85, 0.7];
/** Rotation about the vertical axis in radians (faces west). */
export const BANQUETTE_YAW = -Math.PI / 2;
/** The top of its cushions, measured from the mesh. */
export const BANQUETTE_SEAT_Y = 0.55;

/**
 * The specials board east of the bar: cocktails and house wine at the adult tier, mocktails and sodas at 13+ (alcohol menus exist only at the adult tier, core/age.ts).
 */
export function specialsBoard(tier: ContentTier): {
  title: string;
  lines: readonly string[];
} {
  return byTier(
    {
      title: "tonight",
      lines: [
        "Velvet Hour .... 14",
        "Cherry Smoke ... 16",
        "Pink Negroni ... 15",
        "Orchard Sour ... 14",
        "Midnight Mule .. 13",
        "House red/white 11",
      ],
    },
    {
      title: "tonight",
      lines: [
        "Berry Hibiscus .. 8",
        "Cherry Cola ..... 9",
        "Pink Lemonade ... 7",
        "Orchard Fizz .... 8",
        "Ginger Cooler .. 8",
        "House lemonade . 5",
      ],
    },
    tier,
  );
}
