// Permanent harvest records shared by the farm and community garden. A rare
// variety is determined by planting, so leaving or reloading cannot reroll it.
import { isRecord } from "../core/typed.ts";

export const RARE_HARVEST_CHANCE = 0.1;
const MAX_HARVESTS = 100_000;

type HarvestCount = { harvests: number; rare: number };
export type HarvestRecord = HarvestCount & {
  plots?: Record<string, HarvestCount>;
};
const MAX_PLOTS = 8;
export type CropMastery<T extends string> = Partial<Record<T, HarvestRecord>>;

export function cleanCropMastery<T extends string>(
  value: unknown,
  ids: readonly T[],
): CropMastery<T> {
  const records: CropMastery<T> = {};
  if (!isRecord(value)) return records;
  for (const id of ids) {
    const entry = value[id];
    if (!isRecord(entry)) continue;
    const count = cleanCount(entry);
    if (!count) continue;
    const plots: Record<string, HarvestCount> = {};
    if (isRecord(entry.plots)) {
      for (let index = 0; index < MAX_PLOTS; index++) {
        const plot = cleanCount(entry.plots[index]);
        if (plot) plots[index] = plot;
      }
    }
    const total = plotTotals(plots);
    records[id] =
      total.harvests > 0 &&
      total.harvests <= count.harvests &&
      total.rare <= count.rare
        ? { ...count, plots }
        : count;
  }
  return records;
}

function cleanCount(entry: unknown): HarvestCount | null {
  if (!isRecord(entry)) return null;
  const { harvests, rare } = entry;
  if (
    typeof harvests !== "number" ||
    !Number.isSafeInteger(harvests) ||
    harvests <= 0
  )
    return null;
  const count = Math.min(MAX_HARVESTS, harvests);
  return {
    harvests: count,
    rare:
      typeof rare === "number" && Number.isSafeInteger(rare)
        ? Math.min(count, Math.max(0, rare))
        : 0,
  };
}

function plotTotals(plots: Record<string, HarvestCount>): HarvestCount {
  return Object.values(plots).reduce(
    (total, plot) => ({
      harvests: total.harvests + plot.harvests,
      rare: total.rare + plot.rare,
    }),
    { harvests: 0, rare: 0 },
  );
}

function maxCount(a: HarvestCount, b: HarvestCount): HarvestCount {
  return {
    harvests: Math.max(a.harvests, b.harvests),
    rare: Math.max(a.rare, b.rare),
  };
}

/** About one in ten plantings yield a rare variety. Mix the low bits of
 * the planted time and plot number, which are fixed when planting finishes. */
export function isRareHarvest(plantedAt: number, plot: number): boolean {
  let hash = Math.imul(plantedAt ^ Math.imul(plot + 1, 0x9e3779b9), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32 < RARE_HARVEST_CHANCE;
}

export function recordHarvest<T extends string>(
  records: CropMastery<T>,
  crop: T,
  rare: boolean,
  plot: number,
): CropMastery<T> {
  const previous = records[crop] ?? { harvests: 0, rare: 0 };
  if (previous.harvests >= MAX_HARVESTS) return records;
  const count = previous.plots?.[plot] ?? { harvests: 0, rare: 0 };
  return {
    ...records,
    [crop]: {
      harvests: previous.harvests + 1,
      rare: previous.rare + Number(rare),
      plots: {
        ...previous.plots,
        [plot]: {
          harvests: count.harvests + 1,
          rare: count.rare + Number(rare),
        },
      },
    },
  };
}

/** Each shared plot has a monotonic counter. Distinct plots contribute both
 * harvests, while two sessions harvesting the same shared plot converge. */
export function mergeCropMastery<T extends string>(
  base: CropMastery<T>,
  incoming: CropMastery<T>,
  ids: readonly T[],
): CropMastery<T> {
  let merged = base;
  for (const id of ids) {
    const record = incoming[id];
    if (!record) continue;
    const previous = merged[id];
    if (!previous) {
      merged = { ...merged, [id]: record };
      continue;
    }
    const plots = { ...previous.plots };
    let changed = false;
    for (const [plot, count] of Object.entries(record.plots ?? {})) {
      const prior = plots[plot] ?? { harvests: 0, rare: 0 };
      if (count.harvests > prior.harvests || count.rare > prior.rare) {
        plots[plot] = maxCount(prior, count);
        changed = true;
      }
    }
    const a = plotTotals(previous.plots ?? {});
    const b = plotTotals(record.plots ?? {});
    const total = plotTotals(plots);
    const harvests = Math.min(
      MAX_HARVESTS,
      total.harvests +
        Math.max(previous.harvests - a.harvests, record.harvests - b.harvests),
    );
    const rare = Math.min(
      harvests,
      total.rare + Math.max(previous.rare - a.rare, record.rare - b.rare),
    );
    if (changed || harvests !== previous.harvests || rare !== previous.rare) {
      merged = {
        ...merged,
        [id]: { harvests, rare, ...(total.harvests ? { plots } : {}) },
      };
    }
  }
  return merged;
}
