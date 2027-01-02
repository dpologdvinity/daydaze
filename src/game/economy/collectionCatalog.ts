// Read-only catalog joining validated save evidence into a discoverable book.
// Each item has a namespaced stable id, independent of its display title.
// Existing journals remain the source of truth for discovery and inventory.

import { CITY_FINDS, FIND_DISTRICTS, findClue } from "../city/events/finds.ts";
import { mayEnter } from "../core/age.ts";
import { CRAFT_IDS, CRAFT_RECIPES } from "../hobbies/crafting.ts";
import { RECIPE_IDS, RECIPES } from "../hobbies/cooking.ts";
import {
  eligibleMuseumItems,
  MUSEUM_ITEMS,
} from "../hobbies/museumDonations.ts";
import { PHOTO_ASSIGNMENTS } from "../photo/photoAssignments.ts";
import { ROOMS, type RoomId } from "../rooms.ts";
import type { PhotoAssignmentId } from "../photo/photoAssignments.ts";
import {
  formatProvenance,
  RESTORATION_IDS,
  RESTORATION_PROJECTS,
} from "../hobbies/restoration.ts";
import { RECORD_IDS, RECORD_PRICE, type RecordId } from "./records.ts";
import type { SaveV1 } from "../save.ts";
import {
  ALBUM_PLACES,
  CLOSET_SETS,
  HOBBY_SETS,
  hobbySetProgress,
  setProgress,
  stickers,
} from "./collections.ts";
import { PRIZE_TABLES } from "./prizes.ts";
import { itemLabel, shopItem, shopName } from "./shop.ts";

/** The tabs in the unified catalog. Each source can add rows without a new
 * inventory field or an additional reward receipt format. */
export const CATALOG_CATEGORIES = [
  "City finds",
  "Wardrobe",
  "Places",
  "Stickers",
  "Museum certificates",
  "Photographs",
  "Crafts",
  "Recipes",
  "Records",
  "Restored antiques",
] as const;
type Category = (typeof CATALOG_CATEGORIES)[number];

/** Stable metadata plus the earned provenance, if discovery is recorded.
 * Provenance is a summary of actual journal evidence, never an invented date. */
export type CatalogEntry = {
  id: string;
  category: Category;
  label: string;
  source: string;
  method: string;
  /** Fixed locations, earned activity records, or actual rare variants. */
  rarity: "fixed" | "earned" | "rare";
  criteria: string;
  hint: string;
  provenance: string | null;
};

/** The validated save slices needed for the catalog. */
type CatalogState = Pick<
  SaveV1,
  | "finds"
  | "donations"
  | "bests"
  | "crafts"
  | "cooking"
  | "farm"
  | "garden"
  | "fishJournal"
  | "restoration"
  | "cabinetRestoration"
> & {
  visited: readonly RoomId[];
  wardrobe: readonly string[];
  photoAssignments?: readonly PhotoAssignmentId[];
  records: readonly RecordId[];
};

/** One entry per real source item. Existing city find donations annotate the
 * same discovery rather than duplicating ownership in the certificate list. */
export function catalogEntries(
  state: CatalogState,
  adultOk: boolean,
): readonly CatalogEntry[] {
  const found = new Set(state.finds);
  const donations = new Set(state.donations);
  const eligible = new Set(eligibleMuseumItems(state).map((item) => item.id));
  const city: CatalogEntry[] = CITY_FINDS.map((item) => ({
    id: `city:${item.id}`,
    category: "City finds",
    label: item.title,
    source: FIND_DISTRICTS[item.district],
    method: "Explore and pick up",
    rarity: "fixed",
    criteria: "One fixed find at this location",
    hint: findClue(item),
    provenance: found.has(item.id)
      ? donations.has(`city:${item.id}`)
        ? "Donated to the museum"
        : "Found"
      : null,
  }));

  const wardrobe: CatalogEntry[] = [
    ...new Set(CLOSET_SETS.flatMap((set) => set.items)),
  ].flatMap((id) => {
    const item = shopItem(id);
    if (!item) return [];
    const source = shopName(item.store);
    return [
      {
        id: `wardrobe:${id}`,
        category: "Wardrobe",
        label: itemLabel(item),
        source,
        method: "Shop for closet pieces",
        rarity: "fixed",
        criteria: `${item.price} coins`,
        hint: `Visit ${source}`,
        provenance: state.wardrobe.includes(id) ? "Owned" : null,
      },
    ];
  });

  const places: CatalogEntry[] = ALBUM_PLACES.filter((room) =>
    mayEnter(room, adultOk),
  ).map((room) => ({
    id: `place:${room}`,
    category: "Places",
    label: ROOMS[room].name,
    source: ROOMS[room].name,
    method: "Visit",
    rarity: "earned",
    criteria: "Arrive once",
    hint: "Find this place on the city map",
    provenance: state.visited.includes(room) ? "Visited" : null,
  }));

  const prizes: CatalogEntry[] = stickers(state.bests)
    .filter((sticker) => mayEnter(PRIZE_TABLES[sticker.game].room, adultOk))
    .map((sticker) => ({
      id: `sticker:${sticker.game}`,
      category: "Stickers",
      label: sticker.label,
      source: ROOMS[PRIZE_TABLES[sticker.game].room].name,
      method: "Play the game",
      rarity: "earned",
      criteria: "Complete a graded round",
      hint: "Visit the prize venue and play",
      provenance: sticker.grade ? `Grade ${sticker.grade}` : null,
    }));

  const certificates: CatalogEntry[] = MUSEUM_ITEMS.filter(
    (item) => item.kind !== "city",
  ).map((item) => ({
    id: item.id,
    category: "Museum certificates",
    label: item.title,
    source: "Museum",
    method: item.kind === "fish" ? "Land a rare catch" : "Harvest a rare crop",
    rarity: "rare",
    criteria:
      item.kind === "fish"
        ? "Catch the named species at its water"
        : "Record at least one rare harvest",
    hint:
      item.kind === "fish"
        ? "Check the fishing journal for the species and bite odds"
        : "Grow the named crop and check crop mastery",
    provenance: eligible.has(item.id)
      ? donations.has(item.id)
        ? "Donated to the museum"
        : "Discovered · Ready to donate"
      : null,
  }));

  const photos: CatalogEntry[] = PHOTO_ASSIGNMENTS.filter((item) =>
    mayEnter(item.room, adultOk),
  ).map((item) => ({
    id: `photo:${item.id}`,
    category: "Photographs",
    label: item.title,
    source: ROOMS[item.room].name,
    method: "Photograph the assignment",
    rarity: "earned",
    criteria: item.clue,
    hint: item.clue,
    provenance: state.photoAssignments?.includes(item.id)
      ? "Assignment completed"
      : null,
  }));

  const crafts: CatalogEntry[] = CRAFT_IDS.map((id) => {
    const record = state.crafts.records[id];
    const recipe = CRAFT_RECIPES[id];
    return {
      id: `craft:${id}`,
      category: "Crafts",
      label: recipe.title,
      source: "Clay Day",
      method: "Craft at the workshop",
      rarity: "earned",
      criteria:
        recipe.pot === null
          ? "Complete the recipe"
          : `Use a pot graded ${recipe.pot} or higher`,
      hint: "Check the workshop recipe for its ingredients",
      provenance: record
        ? `Crafted ${record.crafted} · Best ${record.best}`
        : null,
    };
  });

  const recipes: CatalogEntry[] = RECIPE_IDS.map((id) => {
    const record = state.cooking.records[id];
    return {
      id: `recipe:${id}`,
      category: "Recipes",
      label: RECIPES[id].title,
      source: "Home kitchen",
      method: "Cook the recipe",
      rarity: "earned",
      criteria: "Complete the cooking steps",
      hint: "Check the kitchen recipe for its ingredients",
      provenance: record
        ? `Cooked ${record.completed} · Best ${record.best}`
        : null,
    };
  });
  const records: CatalogEntry[] = RECORD_IDS.map((id) => ({
    id: `record:${id}`,
    category: "Records",
    label: id
      .split("-")
      .map((word) => word[0].toUpperCase() + word.slice(1))
      .join(" "),
    source: "Vinyl Vault",
    method: "Buy a record",
    rarity: "fixed",
    criteria: `${RECORD_PRICE} coins`,
    hint: "Visit the record shop on Gallery Row",
    provenance: state.records.includes(id) ? "Owned" : null,
  }));
  const antiques: CatalogEntry[] = RESTORATION_IDS.map((id) => {
    const project = RESTORATION_PROJECTS[id];
    const saved = state[project.key];
    return {
      id: `restoration:${id}`,
      category: "Restored antiques",
      label: project.label,
      source: "Thrift Temple",
      method: "Restore an antique",
      rarity: "earned",
      criteria: "Buy, clean, sand and choose a finish",
      hint: "Visit the restoration bench at the Thrift Temple",
      provenance:
        saved?.stage === "finished"
          ? [saved.finish, formatProvenance(saved)].filter(Boolean).join(" · ")
          : null,
    };
  });
  return [
    ...city,
    ...wardrobe,
    ...places,
    ...prizes,
    ...certificates,
    ...photos,
    ...crafts,
    ...recipes,
    ...records,
    ...antiques,
  ];
}

/** Existing closet goals keep their old ids and payouts. The new workshop and
 * kitchen goals use the same receipts and generic progress presentation. */
export function catalogGoals(
  state: Pick<
    CatalogState,
    | "wardrobe"
    | "crafts"
    | "cooking"
    | "records"
    | "restoration"
    | "cabinetRestoration"
  >,
) {
  return [
    ...CLOSET_SETS.map((set) => ({
      ...setProgress(set, state.wardrobe),
      id: set.id,
      label: set.label,
      reward: set.reward,
      hobby: false,
    })),
    ...HOBBY_SETS.map((set) => ({
      ...hobbySetProgress(state, set.id),
      ...set,
      hobby: true,
    })),
  ];
}
