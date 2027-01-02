// Sunny Acres Farm: crop plots, growth stages, watering, harvesting, farm stand sales, and animal pens.
// The first half is the pure, immutable farm state machine (every function
// returns a new FarmSave; times are epoch milliseconds passed in by the
// caller); the second half is the room layout in room-local meters (x east,
// z south) shared with rooms.ts and the client scene. Saves come from
// localStorage, so `cleanFarm` validates everything it reads.
import type { Vec2 } from "../../core/walk.ts";
import { rectFenceSpots } from "./zoo.ts";
import {
  cleanCropMastery,
  isRareHarvest,
  recordHarvest,
  type CropMastery,
} from "../../hobbies/cropMastery.ts";
import {
  addReceipt,
  cleanReceipts,
  type HarvestReceipt,
} from "../../hobbies/harvestLedger.ts";
import { typedKeys } from "../../core/typed.ts";

// UTC day number for the daily produce allowance (matches challenges.dayOf
// without importing challenges -> prizes -> rooms, which would create a cycle).
const DAY_MS = 86_400_000;
const dayOf = (ms: number): number => Math.floor(ms / DAY_MS);

/** The four crops that can be planted. */
export type CropId = "carrot" | "tomato" | "corn" | "wheat";

/** A crop's tuning: coin prices, how long it grows once watered, and the
 * inclusive harvest yield range. `rareName` is the rare variant's name. */
export type CropDef = {
  readonly id: CropId;
  readonly name: string;
  readonly rareName: string;
  readonly seedPrice: number;
  readonly sellPrice: number;
  readonly growthDurationMs: number;
  readonly yieldMin: number;
  readonly yieldMax: number;
};

/** All four farm crops with prices (coins) and cozy growth timers (20 to 60
 * minutes of real time, progressing offline). */
export const CROPS: Record<CropId, CropDef> = {
  carrot: {
    id: "carrot",
    name: "Carrot",
    rareName: "Purple carrot",
    seedPrice: 4,
    sellPrice: 12,
    growthDurationMs: 1_200_000,
    yieldMin: 2,
    yieldMax: 4,
  },
  tomato: {
    id: "tomato",
    name: "Tomato",
    rareName: "Striped tomato",
    seedPrice: 6,
    sellPrice: 18,
    growthDurationMs: 2_400_000,
    yieldMin: 2,
    yieldMax: 3,
  },
  corn: {
    id: "corn",
    name: "Corn",
    rareName: "Glass gem corn",
    seedPrice: 10,
    sellPrice: 30,
    growthDurationMs: 3_600_000,
    yieldMin: 1,
    yieldMax: 3,
  },
  wheat: {
    id: "wheat",
    name: "Wheat",
    rareName: "Black wheat",
    seedPrice: 5,
    sellPrice: 15,
    growthDurationMs: 1_800_000,
    yieldMin: 3,
    yieldMax: 5,
  },
};

/** Where harvested produce can be sold. */
export type ProduceBuyer = "stand" | "market";

/** Bunches sold per UTC day (shared across stand and markets) that pay full price. */
export const PRODUCE_FULL_PAY_BUNCHES = 12;

/** Full price paid per bunch at Skyline Supply or a farmers market stall (1.25x stand price, floored). */
export function marketSell(crop: CropId): number {
  return Math.floor(1.25 * CROPS[crop].sellPrice);
}

/** The crop ids, in declaration order. */
export const CROP_IDS = typedKeys(CROPS);

/** Type guard: whether `value` names a crop (own keys only). */
export function isCropId(value: unknown): value is CropId {
  return typeof value === "string" && Object.hasOwn(CROPS, value);
}

/** One soil plot. `plantedAt` and `wateredAt` are epoch ms; `wateredAt` is
 * null until watered (growth only starts then), and 0 is stored as null. */
export type PlotState = {
  crop: CropId | null;
  plantedAt: number;
  wateredAt: number | null;
};

/** Daily allowance ledger for produce sold across the farm stand and markets. */
export type FarmProduce = {
  day: number;
  sold: number;
};

/** The empty allowance (day 0, nothing sold). */
export const NO_FARM_PRODUCE: FarmProduce = { day: 0, sold: 0 };

/** The whole persisted farm: plots, harvested produce in hand (`groceries`),
 * when each animal was last fed (epoch ms by animal id) and the rest. */
export type FarmSave = {
  plots: PlotState[];
  groceries: Record<CropId, number>;
  animalsFedAt: Record<string, number>;
  produce: FarmProduce;
  mastery: CropMastery<CropId>;
  /** Receipts that make each harvest count once across tabs and devices. */
  harvests: HarvestReceipt<CropId>[];
};

/** How many plots every farm has; saves are padded or cut to this. */
export const PLOT_COUNT = 6;

/** Creates a fresh farm with 6 empty soil plots and empty harvest inventory. */
export function createDefaultFarm(): FarmSave {
  const plots: PlotState[] = [];
  for (let i = 0; i < PLOT_COUNT; i++) {
    plots.push({ crop: null, plantedAt: 0, wateredAt: null });
  }
  return {
    plots,
    groceries: {
      carrot: 0,
      tomato: 0,
      corn: 0,
      wheat: 0,
    },
    animalsFedAt: {},
    produce: { ...NO_FARM_PRODUCE },
    mastery: {},
    harvests: [],
  };
}

/** The own fields of a stored object (empty for anything else). */
function fieldsOf(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value))
    : {};
}

/** `value` when it is a non-negative integer, else 0. */
function nonNegInt(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? value
    : 0;
}

/** Validated daily produce ledger; bad fields become 0. */
function cleanProduce(raw: unknown): FarmProduce {
  const pr = fieldsOf(raw);
  return { day: nonNegInt(pr.day), sold: nonNegInt(pr.sold) };
}

/**
 * Validates and salvages stored farm state from localStorage JSON.
 */
export function cleanFarm(raw: unknown): FarmSave {
  const fallback = createDefaultFarm();
  if (typeof raw !== "object" || raw === null) return fallback;

  const data = fieldsOf(raw);
  const plots: PlotState[] = [];
  const stored = data.plots;
  if (Array.isArray(stored)) {
    for (let i = 0; i < PLOT_COUNT; i++) {
      const p = fieldsOf(stored[i]);
      if (stored[i] && typeof stored[i] === "object") {
        const crop = isCropId(p.crop) ? p.crop : null;
        const plantedAt = nonNegInt(p.plantedAt);
        const wateredAt = nonNegInt(p.wateredAt) || null;
        plots.push({ crop, plantedAt, wateredAt });
      } else {
        plots.push({ crop: null, plantedAt: 0, wateredAt: null });
      }
    }
  } else {
    plots.push(...fallback.plots);
  }

  const groceries: Record<CropId, number> = {
    carrot: 0,
    tomato: 0,
    corn: 0,
    wheat: 0,
  };
  const g = fieldsOf(data.groceries);
  for (const id of CROP_IDS) {
    const n = g[id];
    if (typeof n === "number" && n > 0) groceries[id] = Math.floor(n);
  }

  const animalsFedAt: Record<string, number> = {};
  for (const [k, v] of Object.entries(fieldsOf(data.animalsFedAt))) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0)
      animalsFedAt[k] = v;
  }

  return {
    plots,
    groceries,
    animalsFedAt,
    produce: cleanProduce(data.produce),
    mastery: cleanCropMastery(data.mastery, CROP_IDS),
    harvests: cleanReceipts(data.harvests, CROP_IDS, PLOT_COUNT),
  };
}

/** Plants a seed on a designated empty plot. */
export function plantSeed(
  farm: FarmSave,
  plotIndex: number,
  crop: CropId,
  now: number,
): { farm: FarmSave; cost: number } | null {
  if (plotIndex < 0 || plotIndex >= farm.plots.length) return null;
  const plot = farm.plots[plotIndex];
  if (plot.crop !== null) return null;

  const def = CROPS[crop];
  if (!def) return null;

  const nextPlots = farm.plots.map((p, i) =>
    i === plotIndex ? { crop, plantedAt: now, wateredAt: null } : { ...p },
  );

  return {
    farm: { ...farm, plots: nextPlots },
    cost: def.seedPrice,
  };
}

/** Waters an unwatered planted plot, beginning its growth stage progression. */
export function waterPlot(
  farm: FarmSave,
  plotIndex: number,
  now: number,
): FarmSave | null {
  if (plotIndex < 0 || plotIndex >= farm.plots.length) return null;
  const plot = farm.plots[plotIndex];
  if (plot.crop === null) return null;
  if (plot.wateredAt !== null) return null;

  const nextPlots = farm.plots.map((p, i) =>
    i === plotIndex ? { ...p, wateredAt: now } : { ...p },
  );

  return { ...farm, plots: nextPlots };
}

/** A plot's growth: the visual `stage`, `progress` (0..1) and whether it can
 * be harvested. */
export type CropGrowth = {
  stage: 0 | 1 | 2 | 3 | 4;
  progress: number;
  ready: boolean;
};

/**
 * Calculates growth progress and current visual model stage:
 * stage 0: dry/unwatered or empty
 * stage 1: early sprout (0% - 33%)
 * stage 2: vegetative growth (33% - 66%)
 * stage 3: flowering / mature (66% - 100%)
 * stage 4: ripe & harvestable (100%+)
 */
export function plotGrowth(plot: PlotState, now: number): CropGrowth {
  if (!plot.crop || plot.wateredAt === null) {
    return { stage: 0, progress: 0, ready: false };
  }

  const def = CROPS[plot.crop];
  const elapsed = Math.max(0, now - plot.wateredAt);
  const progress = Math.min(1, elapsed / def.growthDurationMs);

  if (progress >= 1) {
    return { stage: 4, progress: 1, ready: true };
  }
  if (progress >= 0.66) {
    return { stage: 3, progress, ready: false };
  }
  if (progress >= 0.33) {
    return { stage: 2, progress, ready: false };
  }
  return { stage: 1, progress, ready: false };
}

/** Harvests a ready crop plot, adding yields to inventory and resetting the soil. */
export function harvestPlot(
  farm: FarmSave,
  plotIndex: number,
  now: number,
  random: () => number = Math.random,
): { farm: FarmSave; crop: CropId; yieldCount: number; rare: boolean } | null {
  if (plotIndex < 0 || plotIndex >= farm.plots.length) return null;
  const plot = farm.plots[plotIndex];
  if (plot.crop === null) return null;

  const growth = plotGrowth(plot, now);
  if (!growth.ready) return null;

  const crop = plot.crop;
  const def = CROPS[crop];
  const yieldCount =
    def.yieldMin + Math.floor(random() * (def.yieldMax - def.yieldMin + 1));

  const nextPlots = farm.plots.map((p, i) =>
    i === plotIndex ? { crop: null, plantedAt: 0, wateredAt: null } : { ...p },
  );

  const nextGroceries = {
    ...farm.groceries,
    [crop]: (farm.groceries[crop] || 0) + yieldCount,
  };

  const rare = isRareHarvest(plot.plantedAt, plotIndex);
  return {
    farm: {
      ...farm,
      plots: nextPlots,
      groceries: nextGroceries,
      mastery: recordHarvest(farm.mastery, crop, rare, plotIndex),
      harvests: addReceipt(farm.harvests, {
        plot: plotIndex,
        plantedAt: plot.plantedAt,
        crop,
        yield: yieldCount,
      }),
    },
    crop,
    yieldCount,
    rare,
  };
}

/** How many bunches still pay full price in `now`'s UTC day (shared across stand and markets). */
export function produceFullPayLeft(farm: FarmSave, now: number): number {
  const sold = farm.produce.day === dayOf(now) ? farm.produce.sold : 0;
  return Math.max(0, PRODUCE_FULL_PAY_BUNCHES - sold);
}

/**
 * Sells `count` bunches of `crop` at the farm stand or a market on `now`'s UTC
 * day. The first `PRODUCE_FULL_PAY_BUNCHES` bunches sold in a day (shared across
 * buyers) pay full price (`sellPrice` at `"stand"`, `marketSell(crop)` at
 * `"market"`); every bunch after pays half the stand price, rounded down.
 */
export function sellProduce(
  farm: FarmSave,
  crop: CropId,
  count: number,
  where: ProduceBuyer,
  now: number,
): { farm: FarmSave; coinsEarned: number } | null {
  if (!Number.isInteger(count) || count <= 0) return null;
  if (!isCropId(crop) || !Number.isFinite(now)) return null;
  const available = farm.groceries[crop] || 0;
  if (available < count) return null;

  const day = dayOf(now);
  const soldToday = farm.produce.day === day ? farm.produce.sold : 0;
  const fullLeft = Math.max(0, PRODUCE_FULL_PAY_BUNCHES - soldToday);
  const fullCount = Math.min(count, fullLeft);
  const halfCount = count - fullCount;

  const def = CROPS[crop];
  const fullPrice = where === "market" ? marketSell(crop) : def.sellPrice;
  const halfPrice = Math.floor(def.sellPrice / 2);
  const coinsEarned = fullCount * fullPrice + halfCount * halfPrice;
  const nextGroceries = {
    ...farm.groceries,
    [crop]: available - count,
  };

  return {
    farm: {
      ...farm,
      groceries: nextGroceries,
      produce: { day, sold: soldToday + count },
    },
    coinsEarned,
  };
}

/** Consumes one bunch of harvested produce from `farm.groceries`, or null when empty. */
export function eatProduce(farm: FarmSave, crop: CropId): FarmSave | null {
  if (!isCropId(crop)) return null;
  const available = farm.groceries[crop] || 0;
  if (available <= 0) return null;
  return {
    ...farm,
    groceries: {
      ...farm.groceries,
      [crop]: available - 1,
    },
  };
}

/** Feed animals in their pasture pens. */
export function feedAnimal(
  farm: FarmSave,
  animalId: string,
  now: number,
): { farm: FarmSave; heart: boolean } {
  return {
    farm: {
      ...farm,
      animalsFedAt: { ...farm.animalsFedAt, [animalId]: now },
    },
    heart: true,
  };
}

/** Fast forwards all planted/watered plots by ms (useful in tests and debug). */
export function fastForwardFarm(farm: FarmSave, ms: number): FarmSave {
  const nextPlots = farm.plots.map((p) => ({
    ...p,
    plantedAt: p.plantedAt > 0 ? p.plantedAt - ms : 0,
    wateredAt: p.wateredAt !== null ? p.wateredAt - ms : null,
  }));
  return { ...farm, plots: nextPlots };
}

// ---------------------------------------------------------------------------
// Room layout for Sunny Acres Farm: bounds, walkable floor, blockers, and portals.
// ---------------------------------------------------------------------------

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** A floor rectangle in room-local meters (x0 < x1, z0 < z1). */
export type Rect = { x0: number; z0: number; x1: number; z1: number };

/** The room's walkable extent in room-local meters (x east, z south). */
export const BOUNDS = { x0: -24, x1: 24, z0: -20, z1: 20 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 16.5];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 18.5];

/** City gate connecting from Suburbia's western sidewalk out to Sunny Acres Farm. */
export const FARM_GATE_DOOR = {
  position: [-445, -266] as const,
  landing: [-445, -262] as const,
};

/** Key building positions on the farm. */
export const BARN_POS: Vec2 = [-13, -8];
export const SILO_POS: Vec2 = [-19, -8];
export const STAND_POS: Vec2 = [10, 12];
/** The farmhand stands on the gravel apron beside the farm stand, facing the path from the gate. */
export const FARMHAND_POS: Vec2 = [6.8, 12.2];
export const TRACTOR_POS: Vec2 = [14, -8];
/** The farm pond in the east yard and the wooden fishing pier. */
export const FARM_POND = { x: 17, z: 2.5, r: 4.0 } as const;
export const FARM_FISH_SPOT: Vec2 = [17, 8];

/** Crop field: 6 plots in two rows of 3. */
export const PLOTS: readonly { id: number; position: Vec2 }[] = [
  { id: 0, position: [-4.5, -4] },
  { id: 1, position: [0, -4] },
  { id: 2, position: [4.5, -4] },
  { id: 3, position: [-4.5, 1] },
  { id: 4, position: [0, 1] },
  { id: 5, position: [4.5, 1] },
];

/** Animal pastures: the north-east pasture for horses, cows and pigs, the
 * south-west one for alpacas, donkeys and sheep. */
export const PASTURES: Record<"pastureNorth" | "pastureSouth", Rect> = {
  pastureNorth: { x0: 6, z0: -18, x1: 22, z1: -3 },
  pastureSouth: { x0: -22, z0: 5, x1: -8, z1: 17 },
};

/** The chickens' yard between the field and the farm stand: open ground, no fence. */
export const CHICKEN_YARD: Rect = { x0: -5, z0: 6, x1: 5, z1: 13 };

/** The animals that live on the farm (each has a creature model). */
export type FarmAnimalKind =
  "cow" | "horse" | "alpaca" | "donkey" | "pig" | "sheep" | "chicken";

/** Every animal wandering its pen (WanderingCreature): kind, pen, speed in
 * meters per second, start angle `phase` in radians, and `dir` (1 or -1) the
 * way it circles. */
export const FARM_ANIMALS: readonly {
  kind: FarmAnimalKind;
  pen: Rect;
  speed: number;
  phase: number;
  dir: 1 | -1;
}[] = [
  { kind: "cow", pen: PASTURES.pastureNorth, speed: 0.5, phase: 0, dir: 1 },
  {
    kind: "horse",
    pen: PASTURES.pastureNorth,
    speed: 0.8,
    phase: 3.14,
    dir: -1,
  },
  { kind: "pig", pen: PASTURES.pastureNorth, speed: 0.5, phase: 1.6, dir: 1 },
  { kind: "pig", pen: PASTURES.pastureNorth, speed: 0.45, phase: 4.8, dir: -1 },
  {
    kind: "alpaca",
    pen: PASTURES.pastureSouth,
    speed: 0.6,
    phase: 1.2,
    dir: 1,
  },
  {
    kind: "donkey",
    pen: PASTURES.pastureSouth,
    speed: 0.6,
    phase: 4.2,
    dir: -1,
  },
  { kind: "sheep", pen: PASTURES.pastureSouth, speed: 0.5, phase: 2.6, dir: 1 },
  {
    kind: "sheep",
    pen: PASTURES.pastureSouth,
    speed: 0.45,
    phase: 5.5,
    dir: -1,
  },
  { kind: "chicken", pen: CHICKEN_YARD, speed: 0.35, phase: 0, dir: 1 },
  { kind: "chicken", pen: CHICKEN_YARD, speed: 0.3, phase: 1.6, dir: -1 },
  { kind: "chicken", pen: CHICKEN_YARD, speed: 0.35, phase: 3.2, dir: 1 },
  { kind: "chicken", pen: CHICKEN_YARD, speed: 0.3, phase: 4.8, dir: -1 },
];

/** The kinds you can feed at the pasture, each once in the list. */
export const FARM_SPECIES: readonly FarmAnimalKind[] = [
  ...new Set(FARM_ANIMALS.map((a) => a.kind)),
];

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** An 8-sided polygon of radius `r` round `at`, for round blockers. */
function round(at: readonly [number, number], r: number): Vec2[] {
  return Array.from({ length: 8 }, (_, i): Vec2 => {
    const a = (i / 8) * Math.PI * 2;
    return [at[0] + r * Math.cos(a), at[1] + r * Math.sin(a)];
  });
}

/** Solid structures the player walks around (barn, pastures, farm stand). */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  // Barn
  box(-18, -14, -8, -2),
  // Silo
  box(-22, -11, -16, -5),
  // the pasture blockers keep the player outside the fences (the animals are
  // not blockers)
  // Pasture North fence
  box(
    PASTURES.pastureNorth.x0,
    PASTURES.pastureNorth.z0,
    PASTURES.pastureNorth.x1,
    PASTURES.pastureNorth.z1,
  ),
  // Pasture South fence
  box(
    PASTURES.pastureSouth.x0,
    PASTURES.pastureSouth.z0,
    PASTURES.pastureSouth.x1,
    PASTURES.pastureSouth.z1,
  ),
  // Farm stand
  box(8, 10, 13, 14),
  // Farm pond water
  round([FARM_POND.x, FARM_POND.z], FARM_POND.r - 0.4),
];

/** Pasture fence panels (the Quaternius fence is 5.9 m long and 1.2 m tall;
 * 0.9 brings it to a farm fence; the picket run only fills about 40% of the
 * model box, so panels are stretched to meet end to end). */
export const PASTURE_FENCE_SPOTS = rectFenceSpots(
  Object.values(PASTURES),
  5.89,
  0.9,
  3.4,
  2.9,
);
