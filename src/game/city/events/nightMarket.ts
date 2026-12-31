// The Chinatown and Koreatown night market: a paved square off the west
// sidewalk of the neighborhood's cross street (x 320), just south of the
// avenue's shopfronts. Two rows of stalls face each other across a lane,
// red lanterns hang over the lane and across the street, and a vendor works
// each stall. Pure data: layout.ts makes the square walkable and the stalls
// and poles solid; src/client/city/events/NightMarket.tsx draws it.
import {
  DEFAULT_LOOK,
  HAIR_COLORS,
  OUTFIT_COLORS,
  SKINS,
  type Look,
} from "../../avatar/look.ts";
import type { Vec2 } from "../../core/walk.ts";
import { hash, pick } from "../hash.ts";

/**
 * The square's bounds in meters (world x east, z south): west of the cross
 * street's west sidewalk (x 311), so x1 is its east edge.
 */
export const MARKET = { x0: 276, x1: 311, z0: 44, z1: 62 } as const;
/** World x of the shopfronts across the street, where the lantern strings end. */
const FACADE_X = 330;

/** What the stalls sell; also the stall's sign text. */
export const MARKET_FOODS = [
  "DUMPLINGS",
  "TTEOKBOKKI",
  "BUBBLE WAFFLES",
  "SKEWERS",
  "BOBA",
  "BAO",
  "HOTTEOK",
  "FISH BALLS",
] as const;
export type MarketFood = (typeof MARKET_FOODS)[number];

/** Foods cooked on the spot, so their stalls steam. */
const STEAMING: readonly MarketFood[] = [
  "DUMPLINGS",
  "TTEOKBOKKI",
  "SKEWERS",
  "BAO",
  "HOTTEOK",
  "FISH BALLS",
];

export type Stall = {
  /** The middle of the stall's footprint, [x, z] in meters. */
  at: Vec2;
  /** The way its counter faces: +1 south (+z), -1 north. */
  facing: 1 | -1;
  food: MarketFood;
  /** Whether steam rises from the stall (see STEAMING). */
  steam: boolean;
  /** CSS hex color of the awning. */
  awning: string;
};

/** Counter width along the row (x), and depth back from the counter (z), meters. */
export const STALL_W = 3.2;
export const STALL_D = 2.6;
/** Stalls in each of the two rows. */
const PER_ROW = 7;
/** Meters between neighboring stall centers along a row. */
const STEP = 4.4;
/** Awning colors, cycled by stall index. */
const AWNINGS = [
  "#d62828",
  "#f77f00",
  "#fcbf49",
  "#2a9d8f",
  "#e5383b",
  "#ff4fb3",
];

/**
 * All 14 stalls: the first PER_ROW hug the square's north edge facing south,
 * the rest hug the south edge facing north, with the lane between them.
 */
export const STALLS: readonly Stall[] = [1, -1].flatMap((facing) =>
  Array.from({ length: PER_ROW }, (_, i): Stall => {
    // k numbers the stalls 0..13 across both rows; stepping the food list by 3
    // (coprime with its length of 8) spreads the foods around.
    const k = facing === 1 ? i : PER_ROW + i;
    const food = MARKET_FOODS[(k * 3) % MARKET_FOODS.length];
    return {
      at: [
        MARKET.x0 + 4 + STEP * i,
        facing === 1
          ? MARKET.z0 + 1 + STALL_D / 2
          : MARKET.z1 - 1 - STALL_D / 2,
      ],
      facing: facing === 1 ? 1 : -1,
      food,
      steam: STEAMING.includes(food),
      awning: AWNINGS[k % AWNINGS.length],
    };
  }),
);

/** The four corners of an axis-aligned rectangle, in winding order. */
function rect(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The solid rectangle a stall occupies (STALL_W by STALL_D around `at`). */
export function stallFootprint({ at: [x, z] }: Stall): Vec2[] {
  return rect(
    x - STALL_W / 2,
    z - STALL_D / 2,
    x + STALL_W / 2,
    z + STALL_D / 2,
  );
}

/**
 * Lantern strings: aisle strings run pole to pole down the lane (along x);
 * street strings run from a pole at the square's east edge to the shopfronts
 * opposite. `y` is the height in meters of both ends; `sag` is how many
 * meters the string dips at its middle.
 */
export type LanternString = { from: Vec2; to: Vec2; y: number; sag: number };

/** World z of each aisle string (inside the lane between the stall rows). */
const LANE_ZS = [50, 56];
/** World z of each string that crosses the street. */
const STREET_ZS = [46.5, 50, 56, 59.5];
/** World x of the poles at the square's east and west ends. */
const POLE_EAST = MARKET.x1 - 0.4;
const POLE_WEST = MARKET.x0 + 1;

export const LANTERN_STRINGS: readonly LanternString[] = [
  ...LANE_ZS.map((z): LanternString => ({
    from: [POLE_WEST, z],
    to: [POLE_EAST, z],
    y: 5.6,
    sag: 0.9,
  })),
  ...STREET_ZS.map((z): LanternString => ({
    from: [POLE_EAST, z],
    to: [FACADE_X, z],
    y: 6.2,
    sag: 0.7,
  })),
];

/** The poles the strings hang from, all inside the square. */
export const LANTERN_POLES: readonly Vec2[] = [
  ...LANE_ZS.map((z): Vec2 => [POLE_WEST, z]),
  ...STREET_ZS.map((z): Vec2 => [POLE_EAST, z]),
];
/** Half the side of a pole's square collision box, meters. */
export const POLE_HALF = 0.12;

/** A lantern every LANTERN_GAP meters along each string, hanging from it. */
const LANTERN_GAP = 1.9;
/** One lantern: world position in meters, and a sway phase (0..2π radians). */
export type Lantern = { x: number; y: number; z: number; phase: number };

export const LANTERNS: readonly Lantern[] = LANTERN_STRINGS.flatMap((s, si) => {
  const length = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
  const n = Math.max(1, Math.round(length / LANTERN_GAP));
  // skip the ends: they sit on the pole and the wall
  return Array.from({ length: n - 1 }, (_, k): Lantern => {
    const t = (k + 1) / n; // fraction along the string
    // The 4t(1-t) term is a parabola: 0 at the ends, 1 at the middle, so the
    // lantern hangs `sag` meters lower there.
    return {
      x: s.from[0] + (s.to[0] - s.from[0]) * t,
      y: s.y - s.sag * 4 * t * (1 - t),
      z: s.from[1] + (s.to[1] - s.from[1]) * t,
      phase: hash(si, k) * Math.PI * 2,
    };
  });
});

/** Everything solid in the market: stall footprints and lantern poles. */
export const MARKET_BLOCKERS: readonly (readonly Vec2[])[] = [
  ...STALLS.map(stallFootprint),
  ...LANTERN_POLES.map(([x, z]) =>
    rect(x - POLE_HALF, z - POLE_HALF, x + POLE_HALF, z + POLE_HALF),
  ),
];

/** A vendor or shopper: ground position [x, z], facing yaw (radians) and look. */
export type MarketPerson = { at: Vec2; yaw: number; look: Look };

/** The hair styles and outfits the market crowd draws from. */
const MARKET_HAIR = ["bob", "ponytail", "buns", "waves", "braids"] as const;
const MARKET_OUTFITS = ["jeans", "blouse", "flares", "mini"] as const;

/** A deterministic look for person `i`: the same person every session. */
function lookOf(i: number): Look {
  return {
    ...DEFAULT_LOOK,
    skin: pick(SKINS, hash(i, 1)).id,
    hairStyle: pick(MARKET_HAIR, hash(i, 2)),
    hairColor: pick(HAIR_COLORS, hash(i, 3)).id,
    outfit: pick(MARKET_OUTFITS, hash(i, 4)),
    outfitColor: pick(OUTFIT_COLORS, hash(i, 5)).id,
  };
}

/**
 * A vendor behind every counter (0.3 m back from the stall's middle), facing
 * out; four shoppers at the counters (stalls 1, 4, 9 and 12), facing in.
 * (sin yaw, cos yaw) is the way each one faces in (x, z), so yaw 0 faces
 * south (+z) and yaw PI faces north.
 */
export const MARKET_PEOPLE: readonly MarketPerson[] = [
  ...STALLS.map(({ at: [x, z], facing }, i): MarketPerson => ({
    at: [x, z - facing * 0.3],
    yaw: facing === 1 ? 0 : Math.PI,
    look: lookOf(i),
  })),
  ...[1, 4, 9, 12].map((s, i): MarketPerson => {
    const { at, facing } = STALLS[s];
    return {
      at: [at[0] + 0.4, at[1] + facing * (STALL_D / 2 + 0.7)],
      yaw: facing === 1 ? Math.PI : 0,
      look: lookOf(100 + i),
    };
  }),
];

/** The indices of the `count` market people nearest `at`, within `radius`
 * meters, nearest first. */
export function nearestMarketPeople(
  at: Vec2,
  count: number,
  radius: number,
): number[] {
  return MARKET_PEOPLE.map((p, i) => ({
    i,
    d: Math.hypot(p.at[0] - at[0], p.at[1] - at[1]),
  }))
    .filter((n) => n.d <= radius)
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((n) => n.i);
}

/** The middle of the market, for culling the whole thing by distance. */
export const MARKET_CENTER: Vec2 = [
  (MARKET.x0 + FACADE_X) / 2,
  (MARKET.z0 + MARKET.z1) / 2,
];
