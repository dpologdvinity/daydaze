// Suburbia Community Garden: raised beds, seed planting, watering,
// wilting and recovery over real days, crop harvesting into grocery inventory,
// and neighbor gardener interactions.
// The first half is the pure, immutable garden state machine (every function
// returns a new GardenSave; times are epoch milliseconds passed in by the
// caller); the second half is the room layout in room-local meters (x east,
// z south) shared with rooms.ts and the client scene. Saves come from
// localStorage or the network, so `cleanGarden` validates everything it reads.
import type { Vec2 } from "../../core/walk.ts";
import type { Spot } from "./zoo.ts";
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

/** The seven crops that can be planted in the beds. */
export type GardenCropId =
  "tomato" | "strawberry" | "sunflower" | "pepper" | "herb" | "rose" | "daisy";

/** A crop's tuning: seed price and harvest coin reward (coins), growth time
 * in watered milliseconds, and the inclusive harvest yield range. `rareName`
 * is the rare variant's name. */
export type GardenCropDef = {
  readonly id: GardenCropId;
  readonly name: string;
  readonly rareName: string;
  readonly seedPrice: number;
  readonly coinsReward: number;
  readonly growthDurationMs: number;
  readonly yieldMin: number;
  readonly yieldMax: number;
};

/** Community garden crops with pricing, growth timers and yields. */
export const GARDEN_CROPS: Record<GardenCropId, GardenCropDef> = {
  tomato: {
    id: "tomato",
    name: "Heirloom Tomato",
    rareName: "Green zebra tomato",
    seedPrice: 5,
    coinsReward: 12,
    growthDurationMs: 120_000,
    yieldMin: 2,
    yieldMax: 4,
  },
  strawberry: {
    id: "strawberry",
    name: "Sweet Strawberry",
    rareName: "White strawberry",
    seedPrice: 6,
    coinsReward: 15,
    growthDurationMs: 90_000,
    yieldMin: 3,
    yieldMax: 5,
  },
  sunflower: {
    id: "sunflower",
    name: "Giant Sunflower",
    rareName: "Ruby sunflower",
    seedPrice: 8,
    coinsReward: 20,
    growthDurationMs: 150_000,
    yieldMin: 1,
    yieldMax: 3,
  },
  pepper: {
    id: "pepper",
    name: "Bell Pepper",
    rareName: "Chocolate pepper",
    seedPrice: 5,
    coinsReward: 14,
    growthDurationMs: 100_000,
    yieldMin: 2,
    yieldMax: 4,
  },
  rose: {
    id: "rose",
    name: "Garden Rose",
    rareName: "Midnight rose",
    seedPrice: 7,
    coinsReward: 16,
    growthDurationMs: 120_000,
    yieldMin: 2,
    yieldMax: 4,
  },
  daisy: {
    id: "daisy",
    name: "White Daisy",
    rareName: "Blushing daisy",
    seedPrice: 4,
    coinsReward: 9,
    growthDurationMs: 80_000,
    yieldMin: 3,
    yieldMax: 5,
  },
  herb: {
    id: "herb",
    name: "Sweet Basil & Herbs",
    rareName: "Purple basil",
    seedPrice: 4,
    coinsReward: 10,
    growthDurationMs: 60_000,
    yieldMin: 3,
    yieldMax: 6,
  },
};

/** The crop ids, in declaration order. */
export const GARDEN_CROP_IDS = typedKeys(GARDEN_CROPS);

/** Type guard: whether `value` names a crop (own keys only). */
export function isGardenCropId(value: unknown): value is GardenCropId {
  return typeof value === "string" && Object.hasOwn(GARDEN_CROPS, value);
}

/** Soil remains moist and enables active crop growth for 12 hours after watering. */
export const SOIL_DRY_MS = 12 * 60 * 60 * 1000;

/** If left unwatered for 24 hours after soil dries out, the plant wilts. */
export const WILTING_THRESHOLD_MS = 24 * 60 * 60 * 1000;

/** One raised bed. `plantedAt` and `wateredAt` are epoch ms (wateredAt is null
 * if never watered); `growthMs` is the growth banked by earlier waterings, so
 * the current moist spell adds on top of it (see `plotGrowth`). */
export type GardenPlotState = {
  claimed: boolean;
  crop: GardenCropId | null;
  plantedAt: number;
  wateredAt: number | null;
  growthMs: number;
};

/** The whole persisted garden. */
export type GardenSave = {
  plots: GardenPlotState[];
  /** Harvested units in storage, by crop. */
  produce: Record<GardenCropId, number>;
  mastery: CropMastery<GardenCropId>;
  /** Receipts that make each harvest count once across tabs and devices. */
  harvests: HarvestReceipt<GardenCropId>[];
  /** A garden arrangement was finished using harvested stems. */
  arrangedBouquet?: true;
};

/** How many raised beds every garden has; saves are padded or cut to this. */
export const GARDEN_PLOT_COUNT = 8;

/** Creates a fresh community garden state with 8 raised bed plots (plot 0 claimed). */
export function createDefaultGarden(): GardenSave {
  const plots: GardenPlotState[] = [];
  for (let i = 0; i < GARDEN_PLOT_COUNT; i++) {
    plots.push({
      claimed: i === 0,
      crop: null,
      plantedAt: 0,
      wateredAt: null,
      growthMs: 0,
    });
  }
  return {
    plots,
    mastery: {},
    harvests: [],
    produce: {
      tomato: 0,
      strawberry: 0,
      sunflower: 0,
      rose: 0,
      daisy: 0,
      pepper: 0,
      herb: 0,
    },
  };
}

/** Extracts the own properties of an object cleanly. */
function fieldsOf(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value))
    : {};
}

/** Validates and salvages garden state from localStorage or network JSON. */
export function cleanGarden(raw: unknown): GardenSave {
  const fallback = createDefaultGarden();
  if (typeof raw !== "object" || raw === null) return fallback;

  const data = fieldsOf(raw);
  const plots: GardenPlotState[] = [];
  const stored = data.plots;

  if (Array.isArray(stored)) {
    for (let i = 0; i < GARDEN_PLOT_COUNT; i++) {
      const p = fieldsOf(stored[i]);
      if (stored[i] && typeof stored[i] === "object") {
        const claimed = typeof p.claimed === "boolean" ? p.claimed : i === 0;
        const crop = isGardenCropId(p.crop) ? p.crop : null;
        const plantedAt =
          typeof p.plantedAt === "number" && p.plantedAt > 0 ? p.plantedAt : 0;
        const wateredAt =
          typeof p.wateredAt === "number" && p.wateredAt > 0
            ? p.wateredAt
            : null;
        const growthMs =
          typeof p.growthMs === "number" && p.growthMs > 0 ? p.growthMs : 0;
        plots.push({ claimed, crop, plantedAt, wateredAt, growthMs });
      } else {
        plots.push({
          claimed: i === 0,
          crop: null,
          plantedAt: 0,
          wateredAt: null,
          growthMs: 0,
        });
      }
    }
  } else {
    plots.push(...fallback.plots);
  }

  const produce: Record<GardenCropId, number> = {
    tomato: 0,
    strawberry: 0,
    sunflower: 0,
    rose: 0,
    daisy: 0,
    pepper: 0,
    herb: 0,
  };
  const prod = fieldsOf(data.produce);
  for (const id of GARDEN_CROP_IDS) {
    const val = prod[id];
    if (typeof val === "number" && val > 0) {
      produce[id] = Math.floor(val);
    }
  }

  return {
    plots,
    produce,
    mastery: cleanCropMastery(data.mastery, GARDEN_CROP_IDS),
    ...(data.arrangedBouquet === true ? { arrangedBouquet: true } : {}),
    harvests: cleanReceipts(data.harvests, GARDEN_CROP_IDS, GARDEN_PLOT_COUNT),
  };
}

/** Claims an unclaimed raised bed plot in the community garden. */
export function claimPlot(
  garden: GardenSave,
  plotIndex: number,
): GardenSave | null {
  if (plotIndex < 0 || plotIndex >= garden.plots.length) return null;
  const target = garden.plots[plotIndex];
  if (target.claimed) return null;

  const nextPlots = garden.plots.map((p, i) =>
    i === plotIndex ? { ...p, claimed: true } : { ...p },
  );
  return { ...garden, plots: nextPlots };
}

/** Plants a selected crop seed on a claimed, empty plot. */
export function plantSeed(
  garden: GardenSave,
  plotIndex: number,
  crop: GardenCropId,
  now: number,
): { garden: GardenSave; cost: number } | null {
  if (plotIndex < 0 || plotIndex >= garden.plots.length) return null;
  const plot = garden.plots[plotIndex];
  if (!plot.claimed || plot.crop !== null) return null;

  const def = GARDEN_CROPS[crop];
  if (!def) return null;

  const nextPlots = garden.plots.map((p, i) =>
    i === plotIndex
      ? {
          claimed: true,
          crop,
          plantedAt: now,
          wateredAt: null,
          growthMs: 0,
        }
      : { ...p },
  );

  return {
    garden: { ...garden, plots: nextPlots },
    cost: def.seedPrice,
  };
}

/** A plot's growth snapshot: visual `stage`, `progress` (0..1), whether it can
 * be harvested, and the soil/plant condition. */
export type CropGrowth = {
  stage: 0 | 1 | 2 | 3 | 4;
  progress: number;
  ready: boolean;
  wilted: boolean;
  dry: boolean;
};

/**
 * Calculates current growth progress, stage, and wilting state:
 * - Stage 0: unwatered or empty soil
 * - Stage 1: sprout (0% - 25%)
 * - Stage 2: vegetative growth (25% - 60%)
 * - Stage 3: flowering / budding (60% - 99%)
 * - Stage 4: ripe & harvestable (100%+)
 * - Wilted: soil dried out and exceeded wilting threshold without water.
 */
export function plotGrowth(plot: GardenPlotState, now: number): CropGrowth {
  if (!plot.crop) {
    return { stage: 0, progress: 0, ready: false, wilted: false, dry: true };
  }

  const def = GARDEN_CROPS[plot.crop];
  let accrued = plot.growthMs;
  let isDry: boolean;
  let isWilted: boolean;

  if (plot.wateredAt === null) {
    // Never watered since planting
    const unwateredTime = Math.max(0, now - plot.plantedAt);
    isDry = true;
    isWilted = unwateredTime > WILTING_THRESHOLD_MS;
  } else {
    const elapsedSinceWater = Math.max(0, now - plot.wateredAt);
    if (elapsedSinceWater <= SOIL_DRY_MS) {
      // Soil is currently moist and actively growing
      accrued += elapsedSinceWater;
      isDry = false;
      isWilted = false;
    } else {
      // Soil has dried out
      accrued += SOIL_DRY_MS;
      isDry = true;
      const dryTime = elapsedSinceWater - SOIL_DRY_MS;
      isWilted = dryTime > WILTING_THRESHOLD_MS;
    }
  }

  const progress = Math.min(1, Math.max(0, accrued / def.growthDurationMs));
  if (progress >= 1) {
    return { stage: 4, progress: 1, ready: true, wilted: isWilted, dry: isDry };
  }
  if (progress >= 0.6) {
    return {
      stage: 3,
      progress,
      ready: false,
      wilted: isWilted,
      dry: isDry,
    };
  }
  if (progress >= 0.25) {
    return {
      stage: 2,
      progress,
      ready: false,
      wilted: isWilted,
      dry: isDry,
    };
  }
  if (accrued > 0) {
    return {
      stage: 1,
      progress,
      ready: false,
      wilted: isWilted,
      dry: isDry,
    };
  }
  return { stage: 0, progress: 0, ready: false, wilted: isWilted, dry: isDry };
}

/** Waters a plot, advancing accrued growth and recovering any wilted plant. */
export function waterPlot(
  garden: GardenSave,
  plotIndex: number,
  now: number,
): GardenSave | null {
  if (plotIndex < 0 || plotIndex >= garden.plots.length) return null;
  const plot = garden.plots[plotIndex];
  if (!plot.claimed || plot.crop === null) return null;

  // Calculate accumulated growth up to now before resetting watered timestamp
  let updatedGrowth = plot.growthMs;
  if (plot.wateredAt !== null) {
    const elapsed = Math.max(0, now - plot.wateredAt);
    updatedGrowth += Math.min(elapsed, SOIL_DRY_MS);
  }

  const def = GARDEN_CROPS[plot.crop];
  updatedGrowth = Math.min(updatedGrowth, def.growthDurationMs);

  const nextPlots = garden.plots.map((p, i) =>
    i === plotIndex
      ? {
          ...p,
          wateredAt: now,
          growthMs: updatedGrowth,
        }
      : { ...p },
  );

  return { ...garden, plots: nextPlots };
}

/** Harvests a ripe crop: adds produce to storage, records mastery and a
 * harvest receipt, and returns the coin reward for the caller to pay. */
export function harvestPlot(
  garden: GardenSave,
  plotIndex: number,
  now: number,
  random: () => number = Math.random,
): {
  garden: GardenSave;
  crop: GardenCropId;
  yieldCount: number;
  coins: number;
  rare: boolean;
} | null {
  if (plotIndex < 0 || plotIndex >= garden.plots.length) return null;
  const plot = garden.plots[plotIndex];
  if (!plot.claimed || plot.crop === null) return null;

  const growth = plotGrowth(plot, now);
  if (!growth.ready) return null;

  const crop = plot.crop;
  const def = GARDEN_CROPS[crop];
  const yieldCount =
    def.yieldMin + Math.floor(random() * (def.yieldMax - def.yieldMin + 1));

  const nextProduce: Record<GardenCropId, number> = {
    ...garden.produce,
    [crop]: (garden.produce[crop] || 0) + yieldCount,
  };

  const nextPlots = garden.plots.map((p, i) =>
    i === plotIndex
      ? {
          claimed: true,
          crop: null,
          plantedAt: 0,
          wateredAt: null,
          growthMs: 0,
        }
      : { ...p },
  );

  const rare = isRareHarvest(plot.plantedAt, plotIndex);
  return {
    garden: {
      ...garden,
      plots: nextPlots,
      produce: nextProduce,
      mastery: recordHarvest(garden.mastery, crop, rare, plotIndex),
      harvests: addReceipt(garden.harvests, {
        plot: plotIndex,
        plantedAt: plot.plantedAt,
        crop,
        yield: yieldCount,
      }),
    },
    crop,
    yieldCount,
    coins: def.coinsReward,
    rare,
  };
}

/** Fast-forwards garden plot growth by ms (used for testing and dev): banks
 * the time as growth and moves the timestamps back by the same amount. */
export function fastForwardGarden(garden: GardenSave, ms: number): GardenSave {
  const nextPlots = garden.plots.map((p) => {
    if (!p.crop) return { ...p };
    return {
      ...p,
      growthMs: p.growthMs + ms,
      plantedAt: p.plantedAt > 0 ? p.plantedAt - ms : 0,
      wateredAt: p.wateredAt !== null ? p.wateredAt - ms : null,
    };
  });
  return { ...garden, plots: nextPlots };
}

// -----------------------------------------------------------------------------
// Layout & Geometry Constants
// -----------------------------------------------------------------------------

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The room's walkable extent in room-local meters (x east, z south). */
export const BOUNDS = { x0: -18, x1: 18, z0: -15, z1: 15 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 11];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 13.5];

/** Suburbia gate door connecting Maple Drive sidewalk into the Community Garden. */
export const GARDEN_GATE_DOOR = {
  position: [-315, -266] as const,
  landing: [-315, -262] as const,
};

/** A raised bed's center and size ([x, z] meters). */
export type RaisedBedDef = {
  readonly id: number;
  readonly position: Vec2;
  readonly size: Vec2;
};

/** 8 raised wooden garden beds laid out in two rows of four. */
export const RAISED_BEDS: readonly RaisedBedDef[] = [
  // North row (z = -3)
  { id: 0, position: [-10.5, -3], size: [3.2, 2.2] },
  { id: 1, position: [-3.5, -3], size: [3.2, 2.2] },
  { id: 2, position: [3.5, -3], size: [3.2, 2.2] },
  { id: 3, position: [10.5, -3], size: [3.2, 2.2] },
  // South row (z = 4)
  { id: 4, position: [-10.5, 4], size: [3.2, 2.2] },
  { id: 5, position: [-3.5, 4], size: [3.2, 2.2] },
  { id: 6, position: [3.5, 4], size: [3.2, 2.2] },
  { id: 7, position: [10.5, 4], size: [3.2, 2.2] },
];

/** Tool shed, compost bins, and water spigot positions. */
export const SHED_POS: Vec2 = [-12.5, -10.5];
export const COMPOST_POS: Vec2 = [11.5, -10.5];
export const WATER_POS: Vec2 = [0, -11];

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** The lot's fixed footprints: shed, compost, spigot basin and the beds. */
const BASE_BLOCKERS: readonly (readonly Vec2[])[] = [
  // Tool shed footprint
  box(
    SHED_POS[0] - 2.5,
    SHED_POS[1] - 2.5,
    SHED_POS[0] + 2.5,
    SHED_POS[1] + 2.5,
  ),
  // Compost bays footprint
  box(
    COMPOST_POS[0] - 2.8,
    COMPOST_POS[1] - 2,
    COMPOST_POS[0] + 2.8,
    COMPOST_POS[1] + 2,
  ),
  // Water spigot basin
  box(WATER_POS[0] - 1, WATER_POS[1] - 1, WATER_POS[0] + 1, WATER_POS[1] + 1),
  // Raised bed boxes (player walks on paths around the beds)
  ...RAISED_BEDS.map((b) =>
    box(
      b.position[0] - b.size[0] / 2,
      b.position[1] - b.size[1] / 2,
      b.position[0] + b.size[0] / 2,
      b.position[1] + b.size[1] / 2,
    ),
  ),
];

/** The picket fence model's panel length in meters (its GLB is 5.9 m wide, 1.16 m tall). */
const PICKET_LENGTH = 5.9;
/** Half the gate gap in the south fence: the arch posts stand at this x. */
export const GATE_HALF = 2.6;

/**
 * A continuous picket fence round the lot. Each side is cut into whole panels
 * stretched to meet end to end (the model's long axis is x, so the stretch is
 * `sx`), with the south side open for the gate arch.
 */
function fenceSpots(): Spot[] {
  const out: Spot[] = [];
  const addLine = (ax: number, az: number, bx: number, bz: number) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / PICKET_LENGTH));
    const yaw = Math.atan2(-(bz - az), bx - ax);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      out.push({
        x: ax + (bx - ax) * f,
        y: 0,
        z: az + (bz - az) * f,
        yaw,
        sx: len / n / PICKET_LENGTH,
        sy: 0.95,
        sz: 1,
      });
    }
  };
  addLine(BOUNDS.x0, BOUNDS.z0, BOUNDS.x1, BOUNDS.z0);
  addLine(BOUNDS.x1, BOUNDS.z0, BOUNDS.x1, BOUNDS.z1);
  addLine(BOUNDS.x0, BOUNDS.z0, BOUNDS.x0, BOUNDS.z1);
  addLine(BOUNDS.x0, BOUNDS.z1, -GATE_HALF, BOUNDS.z1);
  addLine(GATE_HALF, BOUNDS.z1, BOUNDS.x1, BOUNDS.z1);
  return out;
}

/** The fence panels round the lot (south side open at the gate). */
export const GARDEN_FENCE_SPOTS: readonly Spot[] = fenceSpots();

/** A flat brick path: x0..x1 by z0..z1 meters. */
export type PathRect = { x0: number; x1: number; z0: number; z1: number };

/** The main path from the gate north between the bed columns, and the cross path between the rows. */
export const GARDEN_PATHS: readonly PathRect[] = [
  { x0: -1.2, x1: 1.2, z0: -9.4, z1: BOUNDS.z1 },
  { x0: -16.5, x1: 16.5, z0: -0.6, z1: 1.4 },
];

/** What the neighbors already grow in the beds you have not claimed yet (bed 0 starts yours). */
export const NEIGHBOR_BEDS: readonly {
  readonly bed: number;
  readonly crop: GardenCropId;
  readonly stage: 1 | 2 | 3 | 4;
}[] = [
  { bed: 1, crop: "tomato", stage: 4 },
  { bed: 2, crop: "sunflower", stage: 4 },
  { bed: 3, crop: "strawberry", stage: 3 },
  { bed: 4, crop: "pepper", stage: 3 },
  { bed: 5, crop: "herb", stage: 4 },
  { bed: 6, crop: "tomato", stage: 2 },
  { bed: 7, crop: "sunflower", stage: 2 },
];

/** Where the greenhouse, cold frames, bench, scarecrow and tool rack stand. */
export const GREENHOUSE_POS: Vec2 = [-13, 10.5];
export const COLD_FRAMES: readonly Vec2[] = [
  [12.5, 9],
  [12.5, 12],
];
export const BENCH_POS: Vec2 = [-6.5, 12.6];
export const SCARECROW_POS: Vec2 = [14.6, 0.2];
export const TOOL_RACK_POS: Vec2 = [-9.6, -10.5];

/** The scene's footprints: the base lot, plus the greenhouse, cold frames, bench and tool rack. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  ...BASE_BLOCKERS,
  box(
    GREENHOUSE_POS[0] - 2.2,
    GREENHOUSE_POS[1] - 1.7,
    GREENHOUSE_POS[0] + 2.2,
    GREENHOUSE_POS[1] + 1.7,
  ),
  ...COLD_FRAMES.map(([x, z]) => box(x - 1.3, z - 0.7, x + 1.3, z + 0.7)),
  box(
    BENCH_POS[0] - 0.95,
    BENCH_POS[1] - 0.4,
    BENCH_POS[0] + 0.95,
    BENCH_POS[1] + 0.4,
  ),
  box(
    TOOL_RACK_POS[0] - 0.3,
    TOOL_RACK_POS[1] - 1.2,
    TOOL_RACK_POS[0] + 0.3,
    TOOL_RACK_POS[1] + 1.2,
  ),
];
