// Home-grown flower arrangements consume the garden's available produce.
import {
  validateBouquet,
  type Bouquet,
  type Stem,
} from "./venues/dining/florist.ts";
import type { GardenCropId, GardenSave } from "./venues/outdoors/garden.ts";

export const GARDEN_STEMS = {
  sunflower: "sunflower",
  rose: "rose",
  daisy: "daisy",
  basil: "herb",
} as const satisfies Partial<Record<Stem, GardenCropId>>;
export type ArrangementOutcome = "saved" | "temporary" | "rejected";
export type GardenStem = keyof typeof GARDEN_STEMS;

function isGardenStem(stem: Stem): stem is GardenStem {
  return Object.hasOwn(GARDEN_STEMS, stem);
}

export function gardenBouquetNeeds(
  bouquet: Bouquet,
): Partial<Record<GardenCropId, number>> | null {
  if (!validateBouquet(bouquet)) return null;
  const needed: Partial<Record<GardenCropId, number>> = {};
  for (const stem of bouquet.stems) {
    if (!isGardenStem(stem)) return null;
    const crop = GARDEN_STEMS[stem];
    needed[crop] = (needed[crop] ?? 0) + 1;
  }
  return needed;
}

export function arrangeGardenBouquet<
  T extends { garden: GardenSave; bouquet: Bouquet | null },
>(save: T, bouquet: Bouquet): T | null {
  const needed = gardenBouquetNeeds(bouquet);
  if (!needed) return null;
  const produce = { ...save.garden.produce };
  for (const crop of Object.values(GARDEN_STEMS)) {
    const count = needed[crop] ?? 0;
    if (produce[crop] < count) return null;
    produce[crop] -= count;
  }
  return {
    ...save,
    garden: { ...save.garden, produce },
    bouquet: { ...bouquet, stems: [...bouquet.stems] },
  };
}
