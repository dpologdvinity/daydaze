// All currently available harvest milestones. The same allowlist determines
// guest XP and account XP; neither can select a reward amount from saved data.
import { confirmEveryReceipt } from "./hobbyHistory.ts";
import type { PetSave } from "../pet.ts";
import { mergePetRecords, mergeUploadedPet } from "../petTraining.ts";
import {
  mergeCarMeetJournal,
  type CarMeetJournal,
} from "../city/carMeetJournal.ts";
import {
  mergePhotoAssignments,
  type PhotoAssignmentId,
} from "../photoAssignments.ts";
import { mergeFishJournals, type FishJournal } from "../fishJournal.ts";
import { mergeStrainCollections, type StrainCollection } from "../inventory.ts";
import { CROP_IDS, type CropId, type FarmSave } from "../farm.ts";
import {
  GARDEN_CROP_IDS,
  type GardenCropId,
  type GardenSave,
} from "../garden.ts";
import { mergeCropMastery, type CropMastery } from "../cropMastery.ts";

type CropRecords = { farm: FarmSave; garden: GardenSave };
type HobbyRecords = CropRecords & {
  carMeets?: CarMeetJournal;
  photoAssignments?: PhotoAssignmentId[];
  fishJournal: FishJournal;
  pet: PetSave | null;
  strainCollection: StrainCollection;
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

export function earnedHobbyMilestones(save: CropRecords): HobbyMilestone[] {
  return [
    ...cropMilestones("farm", CROP_IDS, save.farm.mastery),
    ...cropMilestones("garden", GARDEN_CROP_IDS, save.garden.mastery),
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
  const strainCollection = mergeStrainCollections(
    crops.strainCollection,
    incoming.strainCollection,
  );
  const carMeets = mergeCarMeetJournal(crops.carMeets, incoming.carMeets);
  const ownPhotos = crops.photoAssignments ?? [];
  const photoAssignments = mergePhotoAssignments(
    ownPhotos,
    incoming.photoAssignments ?? [],
  );
  return carMeets === crops.carMeets &&
    photoAssignments === ownPhotos &&
    fishJournal === crops.fishJournal &&
    pet === crops.pet &&
    strainCollection === crops.strainCollection
    ? crops
    : {
        ...crops,
        fishJournal,
        pet,
        strainCollection,
        ...(carMeets ? { carMeets } : {}),
        ...(photoAssignments.length ? { photoAssignments } : {}),
      };
}

/** The completion receipts in a validated journal are the scored activities
 * eligible for a server award. The server records each ID with the same write. */
export const HOBBY_SCORE_GAMES = ["pet-show"] as const;
export type HobbyScoreReceipt = {
  id: string;
  game: (typeof HOBBY_SCORE_GAMES)[number];
  score: number;
  sequence: number;
  confirmed?: true;
  accountPending?: true;
};
export function earnedHobbyScores(save: HobbyRecords): HobbyScoreReceipt[] {
  return (save.pet?.training.showHistory ?? []).map((entry) => ({
    ...entry,
    game: "pet-show",
  }));
}

/** The server calls this only in the same revision as accepted scores. */
export function confirmHobbyScores<T extends HobbyRecords>(save: T): T {
  const pet = save.pet;
  if (!pet) return save;
  const showHistory = confirmEveryReceipt(pet.training.showHistory);
  return showHistory === pet.training.showHistory
    ? save
    : { ...save, pet: { ...pet, training: { ...pet.training, showHistory } } };
}

export type KnownHobbyReceipt = (game: string, id: string) => boolean;
export function mergeHobbyUpload<T extends HobbyRecords>(
  stored: T,
  incoming: T,
  hobbiesOnly: boolean,
  known: KnownHobbyReceipt,
): T {
  const base = hobbiesOnly ? stored : incoming;
  const pet = mergeUploadedPet(stored.pet, incoming.pet, (id) =>
    known("pet-show", id),
  );
  const journal =
    hobbiesOnly && stored.pet && pet
      ? { ...stored.pet, training: pet.training }
      : pet;
  return mergeHobbyRecords(
    { ...base, pet: journal },
    { ...(hobbiesOnly ? incoming : stored), pet: journal },
  );
}
