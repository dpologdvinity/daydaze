// All currently available harvest milestones. The same allowlist determines
// guest XP and account XP; neither can select a reward amount from saved data.
import { CITY_FINDS, FIND_XP, mergeFinds } from "../city/finds.ts";
import {
  mergeCraftSave,
  missingCraftRuns,
  type CraftSave,
} from "../crafting.ts";
import {
  mergeCookingSave,
  missingCookingRuns,
  type CookingSave,
} from "../cooking.ts";
import type { FiredPot } from "../pottery.ts";
import type { PetSave } from "../pet.ts";
import { mergePetRecords } from "../petTraining.ts";
import { mergeFishJournals, type FishJournal } from "../fishJournal.ts";
import { CROP_IDS, type CropId, type FarmSave } from "../farm.ts";
import {
  GARDEN_CROP_IDS,
  type GardenCropId,
  type GardenSave,
} from "../garden.ts";
import { mergeCropMastery, type CropMastery } from "../cropMastery.ts";
import {
  DONATION_XP,
  MUSEUM_ITEMS,
  eligibleMuseumItems,
  mergeMuseumDonations,
} from "../museumDonations.ts";

type CropRecords = { farm: FarmSave; garden: GardenSave };
type HobbyRecords = CropRecords & {
  fishJournal: FishJournal;
  pet: PetSave | null;
  cooking: CookingSave;
  crafts: CraftSave;
  pots: FiredPot[];
  pottery: FiredPot | null;
  finds: readonly string[];
  donations: readonly string[];
};

export const CROP_MILESTONES = [
  { id: "1", harvests: 1, xp: 20 },
  { id: "5", harvests: 5, xp: 40 },
  { id: "15", harvests: 15, xp: 80 },
  { id: "rare", harvests: 0, xp: 50 },
] as const;

type HobbyMilestone = { id: string; xp: number; ladder: "hustle" | "fame" };

const knownClaims = new Set(
  [
    ...CROP_IDS.map((id) => `farm:${id}`),
    ...GARDEN_CROP_IDS.map((id) => `garden:${id}`),
  ].flatMap((id) =>
    CROP_MILESTONES.map((milestone) => `${id}:${milestone.id}`),
  ),
);

for (const item of CITY_FINDS) knownClaims.add(`find:${item.id}`);
for (const item of MUSEUM_ITEMS) knownClaims.add(`donation:${item.id}`);

export function cleanHobbyClaims(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter(
        (id): id is string => typeof id === "string" && knownClaims.has(id),
      ),
    ),
  ];
}

function cropMilestones<T extends CropId | GardenCropId>(
  venue: "farm" | "garden",
  ids: readonly T[],
  mastery: CropMastery<T>,
): HobbyMilestone[] {
  const result: HobbyMilestone[] = [];
  for (const crop of ids) {
    const record = mastery[crop];
    if (!record) continue;
    for (const milestone of CROP_MILESTONES) {
      if (
        milestone.id === "rare"
          ? record.rare > 0
          : record.harvests >= milestone.harvests
      )
        result.push({
          id: `${venue}:${crop}:${milestone.id}`,
          xp: milestone.xp,
          ladder: "hustle",
        });
    }
  }
  return result;
}

export function earnedHobbyMilestones(save: HobbyRecords): HobbyMilestone[] {
  const eligible = new Set(eligibleMuseumItems(save).map((item) => item.id));
  return [
    ...cropMilestones("farm", CROP_IDS, save.farm.mastery),
    ...cropMilestones("garden", GARDEN_CROP_IDS, save.garden.mastery),
    ...save.finds.flatMap((id): HobbyMilestone[] =>
      knownClaims.has(`find:${id}`)
        ? [{ id: `find:${id}`, xp: FIND_XP, ladder: "hustle" }]
        : [],
    ),
    ...save.donations.flatMap((id): HobbyMilestone[] =>
      eligible.has(id)
        ? [{ id: `donation:${id}`, xp: DONATION_XP, ladder: "fame" }]
        : [],
    ),
  ];
}

/** Merge permanent crop records while keeping the base save's plots, coins
 * and produce. Only compare snapshots that belong to the same player. */
export function mergeCropRecords<T extends CropRecords>(
  base: T,
  incoming: CropRecords,
): T {
  const farm = mergeCropMastery(
    base.farm.mastery,
    incoming.farm.mastery,
    CROP_IDS,
  );
  const garden = mergeCropMastery(
    base.garden.mastery,
    incoming.garden.mastery,
    GARDEN_CROP_IDS,
  );
  if (farm === base.farm.mastery && garden === base.garden.mastery) return base;
  return {
    ...base,
    farm: { ...base.farm, mastery: farm },
    garden: { ...base.garden, mastery: garden },
  };
}

/** Merge the permanent records together while preserving the base inventory. */
export function mergeHobbyRecords<T extends HobbyRecords>(
  base: T,
  incoming: HobbyRecords,
): T {
  const crops = mergeCropRecords(base, incoming);
  const fishJournal = mergeFishJournals(
    crops.fishJournal,
    incoming.fishJournal,
  );
  const pet = mergePetRecords(crops.pet, incoming.pet);
  const finds = mergeFinds(crops.finds, incoming.finds);
  const merged =
    fishJournal === crops.fishJournal &&
    pet === crops.pet &&
    finds === crops.finds
      ? crops
      : { ...crops, fishJournal, pet, finds };
  const cooked = mergeCookingSave(merged, incoming.cooking);
  return mergeMuseumDonations(
    mergeCraftSave(cooked, incoming.crafts),
    incoming,
  );
}

/** An ordinary stale upload may have missed material consumption. Keep the
 * cloud pantry for conflicting runs and replay only the incoming receipts. */
export function mergeHobbyUpload<T extends HobbyRecords>(
  stored: T,
  incoming: T,
  hobbiesOnly: boolean,
): T {
  if (hobbiesOnly) return mergeHobbyRecords(stored, incoming);
  const merged = mergeHobbyRecords(incoming, stored);
  if (
    !missingCookingRuns(stored.cooking, merged.cooking) &&
    !missingCraftRuns(stored.crafts, merged.crafts)
  )
    return merged;
  const base = {
    ...incoming,
    cooking: stored.cooking,
    crafts: stored.crafts,
    pots: stored.pots,
    pottery: stored.pottery,
    farm: { ...incoming.farm, groceries: stored.farm.groceries },
    garden: { ...incoming.garden, produce: stored.garden.produce },
  };
  return mergeHobbyRecords(mergeHobbyRecords(base, stored), incoming);
}

/** The completion receipts in a validated journal are the scored activities
 * eligible for a server award. The server records each ID with the same write. */
export type HobbyScoreReceipt = {
  id: string;
  game: "pet-show" | "home-cooking" | "crafting";
  practice?: true;
  score: number;
  sequence: number;
};
export function earnedHobbyScores(save: HobbyRecords): HobbyScoreReceipt[] {
  return [
    ...(save.pet?.training.showHistory ?? []).map(
      (entry): HobbyScoreReceipt => ({ ...entry, game: "pet-show" }),
    ),
    ...(save.cooking.history ?? []).map((entry): HobbyScoreReceipt => ({
      ...entry,
      game: "home-cooking",
      ...(entry.recipe === "practice" ? { practice: true } : {}),
    })),
    ...(save.crafts.history ?? []).map((entry): HobbyScoreReceipt => ({
      ...entry,
      game: "crafting",
      ...(entry.recipe === "paper-star" ? { practice: true } : {}),
    })),
  ];
}

export function freeHobbyPractices(
  save: HobbyRecords,
): Set<HobbyScoreReceipt["game"]> {
  const practiced = new Set<HobbyScoreReceipt["game"]>();
  if (save.cooking.records.practice) practiced.add("home-cooking");
  if (save.crafts.records["paper-star"]) practiced.add("crafting");
  return practiced;
}
