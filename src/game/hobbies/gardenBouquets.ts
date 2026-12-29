// Home-grown flower arrangements consume the garden's available produce: each
// garden stem in a bouquet uses up one of its crop, and a bouquet shown in the
// apartment sits in a placed vase or on the window sill. Pure.
import { FURNITURE_CATALOG, type Furniture } from "../home/decor.ts";
import { centerOf } from "../seats.ts";
import {
  validateBouquet,
  type Bouquet,
  type Stem,
} from "../venues/dining/florist.ts";
import type { GardenCropId, GardenSave } from "../venues/outdoors/garden.ts";

/** Which garden crop each bouquet stem is grown from (basil is the garden's "herb"). */
export const GARDEN_STEMS = {
  sunflower: "sunflower",
  rose: "rose",
  daisy: "daisy",
  basil: "herb",
} as const satisfies Partial<Record<Stem, GardenCropId>>;
/** How an arrangement attempt ended: stored, kept only for now, or refused. */
export type ArrangementOutcome = "saved" | "temporary" | "rejected";
/** A stem that can come from the garden. */
export type GardenStem = keyof typeof GARDEN_STEMS;

/** A display position [x, y, z] in meters in the apartment. */
export type BouquetSpot = readonly [number, number, number];
/** Where and how big to draw a displayed bouquet. */
export type BouquetDisplaySpot = {
  position: BouquetSpot;
  /** 1 in a furniture vase, 0.9 for the built-in vase on the sill. */
  scale: number;
  /** True when it stands in a placed `vase` piece rather than at the default spot. */
  inFurnitureVase: boolean;
};

/**
 * Matches BouquetModel's stem anchor (y = 0.30 inside a 0.34 m built-in vase)
 * to the rim of a placed apartment `vase` furniture piece (height 0.45 m).
 */
const PLACED_VASE_RIM_OFFSET = 0.34;

/**
 * Picks where to display a saved bouquet in the apartment: inside the first
 * placed `vase` furniture piece on the grid, or at `defaultSpot` (the window
 * sill) when no vase is placed. In a vase the bouquet's y is the vase's height
 * minus PLACED_VASE_RIM_OFFSET (0.11 m), rounded to 4 decimals.
 */
export function bouquetDisplaySpot(
  items: readonly Furniture[],
  defaultSpot: BouquetSpot,
): BouquetDisplaySpot {
  const vase = items.find((item) => item.id === "vase");
  if (!vase) {
    return { position: defaultSpot, scale: 0.9, inFurnitureVase: false };
  }
  const [x, z] = centerOf(vase);
  const y = Number(
    (FURNITURE_CATALOG.vase.height - PLACED_VASE_RIM_OFFSET).toFixed(4),
  );
  return {
    position: [x, y, z],
    scale: 1,
    inFurnitureVase: true,
  };
}

/**
 * Named recipes, richest first: the first one whose stems are all in the
 * bouquet names it in bouquetPairingNote.
 */
export const GARDEN_PAIRINGS = [
  {
    id: "showcase",
    name: "Garden showcase",
    stems: ["sunflower", "rose", "daisy", "basil"],
    note: "All four garden stems for peak color harmony.",
  },
  {
    id: "meadow",
    name: "Meadow bundle",
    stems: ["sunflower", "daisy", "basil"],
    note: "Bright blooms balanced with fresh basil.",
  },
  {
    id: "cottage",
    name: "Cottage classic",
    stems: ["rose", "daisy", "basil"],
    note: "Soft petals paired with garden greens.",
  },
  {
    id: "sunlit",
    name: "Sunlit trio",
    stems: ["sunflower", "rose", "daisy"],
    note: "Warm yellow, pink, and crisp white.",
  },
  {
    id: "harvest",
    name: "Warm harvest",
    stems: ["sunflower", "rose", "basil"],
    note: "Bold blooms softened with green basil.",
  },
] as const satisfies readonly {
  id: string;
  name: string;
  stems: readonly GardenStem[];
  note: string;
}[];

/**
 * A short recipe pairing note for the player's current garden draft: the first
 * matching recipe, else a nudge to add more (two or more distinct stems) or to
 * start mixing.
 */
export function bouquetPairingNote(bouquet: Bouquet): string {
  const present = new Set<Stem>(bouquet.stems);
  for (const pairing of GARDEN_PAIRINGS) {
    if (pairing.stems.every((stem) => present.has(stem))) {
      return `${pairing.name}: ${pairing.note}`;
    }
  }
  if (present.size >= 2) {
    return "Pair another bloom or basil leaf for a full garden recipe.";
  }
  return "Mix sunflowers, roses, daisies, and basil for higher harmony.";
}

/** Type guard: whether a stem comes from the garden (own keys only). */
function isGardenStem(stem: Stem): stem is GardenStem {
  return Object.hasOwn(GARDEN_STEMS, stem);
}

/**
 * The garden crops a bouquet uses up, by crop id with a count each; null when
 * the bouquet is invalid or holds a stem the garden cannot supply.
 */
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

/**
 * Arranges a bouquet from the garden: takes the stems out of the garden's
 * produce and stores a copy as the saved bouquet. Null when the bouquet is not
 * garden-only or any crop is short. Returns a new save.
 */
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
    garden: { ...save.garden, produce, arrangedBouquet: true },
    bouquet: { ...bouquet, stems: [...bouquet.stems] },
  };
}
