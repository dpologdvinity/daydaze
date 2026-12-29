// The Uptown farmers market: on weekends (the player's own clock, like the
// city's daylight) eight timber stalls on the green west of the park's
// north-south path open up under their striped awnings, with crates of
// produce, bunting and a vendor behind every counter. The stalls themselves
// stand all week (closed, bare and unmanned), so the walk rules never change.
// Four stalls sell a crop into the farm's harvested produce (farm.ts
// groceries) at 1.5 times (rounded up) what Sunny Acres Farm's stand pays for
// it, a convenience rather than a profit; the other four are for browsing and
// chatting. Pure data and rules; FarmersMarket.tsx draws it. World coordinates
// are meters, x east and z south.
import {
  CROPS,
  type CropId,
  type FarmSave,
} from "../../venues/outdoors/farm.ts";
import {
  DEFAULT_LOOK,
  HAIR_COLORS,
  OUTFIT_COLORS,
  SKINS,
  type Look,
} from "../../avatar/look.ts";
import { spend } from "../../economy/wallet.ts";
import type { Vec2 } from "../../core/walk.ts";
import { hash, pick } from "../hash.ts";
import { MARKET_GREEN } from "../park/park.ts";
import { typedKeys } from "../../core/typed.ts";

/** The days it opens (Date.getDay: 0 Sunday, 6 Saturday) and the hours on the
 * player's local clock: from 8:00 up to (not including) 16:00. */
export const OPEN_DAYS: readonly number[] = [0, 6];
export const OPEN_FROM = 8;
export const OPEN_UNTIL = 16;

/** Whether the market is open on `day` (getDay) at `hour` (0..24, fractions for minutes). */
export const marketOpen = (day: number, hour: number): boolean =>
  OPEN_DAYS.includes(day) && hour >= OPEN_FROM && hour < OPEN_UNTIL;

/** `?market=1` (open) or `?market=0` (closed) from a query string, or null. */
export function marketFlag(search: string): boolean | null {
  const m = /[?&]market=([01])(?:&|$)/.exec(search);
  return m ? m[1] === "1" : null;
}

/** World x of the lane between the two rows (they run along z), down the middle of the green. */
export const LANE_X = (MARKET_GREEN.x0 + MARKET_GREEN.x1) / 2;

/** The stall model (farm/market-stand.glb, 0.95 x 1.19 m) is drawn this big. */
export const STALL_SCALE = 2.4;
/** Its footprint at that size: depth (toward the lane) and width (along it). */
export const STALL_DEPTH = 0.95 * STALL_SCALE;
export const STALL_WIDTH = 1.19 * STALL_SCALE;
/** The top of its shelf above the ground (m), and how far the shelf reaches
 * ([half depth along x, half width along z], m) at that size. */
export const SHELF_Y = 0.49 * STALL_SCALE;
export const SHELF_HALF: Vec2 = [0.3 * STALL_SCALE, 0.52 * STALL_SCALE];

/** The produce models (public/models/props/food-<name>.glb) and how big each is drawn (m). */
export const PRODUCE_SIZE = {
  Apple: 0.22,
  Orange: 0.22,
  Banana: 0.28,
  Carrot: 0.32,
  Turnip: 0.28,
  Lettuce_Whole: 0.3,
  Tomato: 0.21,
  Pepper_Red: 0.24,
  Eggplant: 0.3,
  Pumpkin: 0.38,
  Avocado: 0.2,
  Broccoli: 0.31,
  Bread: 0.34,
} as const;
/** A produce model's name (the glb's file stem, after `food-`). */
export type Produce = keyof typeof PRODUCE_SIZE;
/** Every produce name, for loading the models. */
export const PRODUCE = typedKeys(PRODUCE_SIZE);

/** One stall: where it stands, what it sells and who works it. */
export type MarketStall = {
  id: string;
  name: string;
  /** The middle of the footprint, [x, z] meters. */
  at: Vec2;
  /** Yaw of the stall model: 0 puts its counter facing +x (the west row, toward the lane), PI faces -x (the east row). */
  yaw: number;
  /** The crop its vendor sells for coins, if any. */
  sells: CropId | null;
  /** What is piled on the shelf and in the crates. */
  display: readonly Produce[];
  /** Awning color, CSS hex. */
  awning: string;
  vendor: { name: string; look: Look };
};

/** World z of each of the four stalls in a row (4.4 m apart), and world x of
 * the west and east rows (3.6 m either side of the lane). */
const ROW_Z = [-309.6, -305.2, -300.8, -296.4] as const;
const ROW_X = [LANE_X - 3.6, LANE_X + 3.6] as const;

/** Hair styles and outfits the vendors are drawn from. */
const HAIR = [
  "bob",
  "ponytail",
  "buns",
  "waves",
  "braids",
  "coils",
  "crop",
] as const;
const OUTFITS = ["jeans", "blouse", "flares", "shorts", "denim-shirt"] as const;

/** A deterministic look for stall `i`'s vendor. */
function vendorLook(i: number): Look {
  return {
    ...DEFAULT_LOOK,
    skin: pick(SKINS, hash(i, 91)).id,
    hairStyle: pick(HAIR, hash(i, 92)),
    hairColor: pick(HAIR_COLORS, hash(i, 93)).id,
    outfit: pick(OUTFITS, hash(i, 94)),
    outfitColor: pick(OUTFIT_COLORS, hash(i, 95)).id,
  };
}

/** The eight stalls in order: the first four are the west row (north to
 * south), the last four the east row. The four with a `sells` crop are the
 * shopping stalls. */
const STALL_DEFS: readonly {
  name: string;
  vendor: string;
  sells: CropId | null;
  display: readonly Produce[];
  awning: string;
}[] = [
  {
    name: "Marigold Roots",
    vendor: "Hollis",
    sells: "carrot",
    display: ["Carrot", "Turnip", "Lettuce_Whole"],
    awning: "#e8782a",
  },
  {
    name: "Red Barn Tomatoes",
    vendor: "Marisol",
    sells: "tomato",
    display: ["Tomato", "Pepper_Red", "Eggplant"],
    awning: "#c8362f",
  },
  {
    name: "Cob & Kernel",
    vendor: "Dev",
    sells: "corn",
    display: ["Pumpkin", "Avocado", "Broccoli"],
    awning: "#e2b32f",
  },
  {
    name: "Daisy's Bakehouse",
    vendor: "Ines",
    sells: "wheat",
    display: ["Bread", "Apple", "Orange"],
    awning: "#d9a5b8",
  },
  {
    name: "Orchard Row",
    vendor: "Tamsin",
    sells: null,
    display: ["Apple", "Orange", "Banana"],
    awning: "#4f9a56",
  },
  {
    name: "Gourd Squad",
    vendor: "Okoye",
    sells: null,
    display: ["Pumpkin", "Eggplant", "Turnip"],
    awning: "#8a5fb5",
  },
  {
    name: "Green Thumb Greens",
    vendor: "Bao",
    sells: null,
    display: ["Lettuce_Whole", "Broccoli", "Avocado"],
    awning: "#2f8f83",
  },
  {
    name: "Sunny Side Stand",
    vendor: "Rosa",
    sells: null,
    display: ["Banana", "Orange", "Tomato"],
    awning: "#e4c83a",
  },
];

/** The placed stalls: rows of four either side of the lane, facing it. */
export const STALLS: readonly MarketStall[] = STALL_DEFS.map((def, i) => {
  const west = i < 4;
  return {
    id: `stall-${i}`,
    name: def.name,
    at: [ROW_X[west ? 0 : 1], ROW_Z[i % 4]],
    yaw: west ? 0 : Math.PI,
    sells: def.sells,
    display: def.display,
    awning: def.awning,
    vendor: { name: def.vendor, look: vendorLook(i) },
  };
});

/** The four corners of an axis-aligned rectangle, in winding order. */
const rect = (x0: number, z0: number, x1: number, z1: number): Vec2[] => [
  [x0, z0],
  [x1, z0],
  [x1, z1],
  [x0, z1],
];

/** A stall's solid footprint (its depth runs along x). */
export const stallFootprint = ({ at: [x, z] }: MarketStall): Vec2[] =>
  rect(
    x - STALL_DEPTH / 2,
    z - STALL_WIDTH / 2,
    x + STALL_DEPTH / 2,
    z + STALL_WIDTH / 2,
  );

/** Every stall is solid all week. */
export const MARKET_BLOCKERS: readonly (readonly Vec2[])[] =
  STALLS.map(stallFootprint);

/** Where a vendor stands: 0.45 m behind the stall's middle (away from the
 * lane), facing the lane. The doll's yaw is its own convention, unlike the
 * stall model's: (sin yaw, cos yaw) is the way a doll faces in (x, z), so
 * PI/2 faces +x (east, for the west row) and -PI/2 faces -x. */
export const vendorSpot = (s: MarketStall): { at: Vec2; yaw: number } => ({
  at: [s.at[0] - Math.cos(s.yaw) * 0.45, s.at[1]],
  yaw: s.yaw === 0 ? Math.PI / 2 : -Math.PI / 2,
});

/** The stall whose counter (the lane edge of its footprint) is nearest `at`
 * and within `range` meters (default 3.2), or null if none is. */
export function stallNear(at: Vec2, range = 3.2): MarketStall | null {
  let best: MarketStall | null = null;
  let bestD = range;
  for (const s of STALLS) {
    // the customer side: the lane edge of the stall
    const d = Math.hypot(
      at[0] - (s.at[0] + Math.cos(s.yaw) * STALL_DEPTH * 0.5),
      at[1] - s.at[1],
    );
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/** What a bunch of produce costs at the market, in coins: 1.5 times the farm
 * stand's sell price, rounded up. */
export const marketPrice = (crop: CropId): number =>
  Math.ceil(CROPS[crop].sellPrice * 1.5);

/**
 * Buys one bunch of `crop` into the farm's groceries (harvested produce in
 * hand), or null when `coins` fall short of marketPrice. Returns the new farm
 * save and the coins left; does not mutate `farm`.
 */
export function buyProduce(
  farm: FarmSave,
  coins: number,
  crop: CropId,
): { farm: FarmSave; coins: number } | null {
  const left = spend(coins, marketPrice(crop));
  if (left === null) return null;
  return {
    coins: left,
    farm: {
      ...farm,
      groceries: { ...farm.groceries, [crop]: (farm.groceries[crop] || 0) + 1 },
    },
  };
}
