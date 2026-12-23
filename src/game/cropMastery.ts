// Permanent harvest records shared by the farm and community garden. A rare
// variety is determined by planting, so leaving or reloading cannot reroll it.
import { isRecord } from "./typed.ts";

export const RARE_HARVEST_CHANCE = 0.1;
const MAX_HARVESTS = 100_000;

export type HarvestRecord = { harvests: number; rare: number };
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
    const { harvests, rare } = entry;
    if (
      typeof harvests !== "number" ||
      !Number.isSafeInteger(harvests) ||
      harvests <= 0
    )
      continue;
    const count = Math.min(MAX_HARVESTS, harvests);
    records[id] = {
      harvests: count,
      rare:
        typeof rare === "number" && Number.isSafeInteger(rare)
          ? Math.min(count, Math.max(0, rare))
          : 0,
    };
  }
  return records;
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
): CropMastery<T> {
  const previous = records[crop] ?? { harvests: 0, rare: 0 };
  return {
    ...records,
    [crop]: {
      harvests: Math.min(MAX_HARVESTS, previous.harvests + 1),
      rare: Math.min(MAX_HARVESTS, previous.rare + Number(rare)),
    },
  };
}

/** Retain discoveries and the highest observed counts from two snapshots.
 * These are permanent records, independent of the produce inventory. */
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
    if (
      previous &&
      previous.harvests >= record.harvests &&
      previous.rare >= record.rare
    )
      continue;
    merged = {
      ...merged,
      [id]: {
        harvests: Math.max(previous?.harvests ?? 0, record.harvests),
        rare: Math.max(previous?.rare ?? 0, record.rare),
      },
    };
  }
  return merged;
}
