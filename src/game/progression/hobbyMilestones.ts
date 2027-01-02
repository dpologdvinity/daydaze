// All currently available hobby milestones (crop harvests, restorations, city
// finds, museum donations) and the merge rules that keep hobby records safe
// across tabs, devices and the account: milestones are derived from the records,
// never from stored amounts. The same allowlist determines guest XP and account
// XP; neither can select a reward amount from saved data. Pure; payment is in
// hobbyRewards.ts and the upload in src/net/client/progressSync.ts.
import { CITY_FINDS, FIND_XP, mergeFinds } from "../city/events/finds.ts";
import {
  mergeCraftSave,
  rebaseCraftPots,
  refundCraftRuns,
  subtractCraftRuns,
  missingCraftRuns,
  type CraftSave,
} from "../hobbies/crafting.ts";
import {
  mergeCookingSave,
  refundCookingRuns,
  subtractCookingRuns,
  missingCookingRuns,
  type CookingSave,
} from "../hobbies/cooking.ts";
import { SHELF_CAP, type FiredPot } from "../minigames/pottery.ts";
import {
  confirmEveryReceipt,
  expiredReceipt,
  historyCheckpoint,
} from "./hobbyHistory.ts";
import type { PetSave } from "../venues/outdoors/pet.ts";
import { mergePetRecords, mergeUploadedPet } from "../hobbies/petTraining.ts";
import { mergeFishJournals, type FishJournal } from "../hobbies/fishJournal.ts";
import {
  mergeStrainCollections,
  type StrainCollection,
} from "../economy/inventory.ts";
import {
  CROP_IDS,
  type CropId,
  type FarmSave,
} from "../venues/outdoors/farm.ts";
import {
  GARDEN_CROP_IDS,
  type GardenCropId,
  type GardenSave,
} from "../venues/outdoors/garden.ts";
import { mergeCropMastery, type CropMastery } from "../hobbies/cropMastery.ts";
import { mergeLedger } from "../hobbies/harvestLedger.ts";
import {
  DONATION_XP,
  MUSEUM_ITEMS,
  eligibleMuseumItems,
  mergeMuseumDonations,
} from "../hobbies/museumDonations.ts";

import {
  mergeRestorationProjects,
  type RestorationProjects,
} from "../hobbies/restoration.ts";
import type { Stash } from "../home/stash.ts";
import {
  mergeSecretJournals,
  SECRET_CHAINS,
  SECRET_CHAIN_IDS,
  type SecretJournal,
} from "../hobbies/secretChains.ts";
import {
  COMMISSIONS,
  MASTER_BREWS,
  RECIPE_IDS,
  commissionReady,
  cleanPerfumery,
  mergePerfumerySave,
  missingPerfumeryRuns,
  refundPerfumeryRuns,
  type PerfumeryJournal,
} from "../hobbies/perfumery.ts";

/** Hustle XP for finishing a restoration project. */
export const ANTIQUE_RESTORATION_XP = 20;
const ANTIQUE_RESTORATION_CLAIM = "restoration:antique-table";
const CABINET_RESTORATION_CLAIM = "restoration:vintage-cabinet";

// The farm and garden records crop milestones read.
type CropRecords = { farm: FarmSave; garden: GardenSave };
// Every record the hobby merges and milestones read or write.
type HobbyRecords = CropRecords &
  RestorationProjects & {
    fishJournal: FishJournal;
    pet: PetSave | null;
    cooking: CookingSave;
    crafts: CraftSave;
    pots: FiredPot[];
    pottery: FiredPot | null;
    finds: readonly string[];
    donations: readonly string[];
    strainCollection: StrainCollection;
    stash: Stash;
    secretChains?: SecretJournal;
    perfumery?: PerfumeryJournal | undefined;
  };

/** Per crop: Hustle XP at 1, 5 and 15 harvests, and for a first rare one
 * (`harvests: 0` there; the rare count decides). */
export const CROP_MILESTONES = [
  { id: "1", harvests: 1, xp: 20 },
  { id: "5", harvests: 5, xp: 40 },
  { id: "15", harvests: 15, xp: 80 },
  { id: "rare", harvests: 0, xp: 50 },
] as const;

/** One payable milestone: its claim id, XP and ladder. */
type HobbyMilestone = { id: string; xp: number; ladder: "hustle" | "fame" };

// Claim id for the first arranged bouquet (20 Hustle XP).
const FIRST_BOUQUET = "garden:bouquet:first";

// Every claim id a save may hold; anything else is dropped on load.
const knownClaims = new Set(
  [
    ...CROP_IDS.map((id) => `farm:${id}`),
    ...GARDEN_CROP_IDS.map((id) => `garden:${id}`),
  ].flatMap((id) =>
    CROP_MILESTONES.map((milestone) => `${id}:${milestone.id}`),
  ),
);

knownClaims.add(ANTIQUE_RESTORATION_CLAIM);
knownClaims.add(CABINET_RESTORATION_CLAIM);
for (const item of CITY_FINDS) knownClaims.add(`find:${item.id}`);
knownClaims.add(FIRST_BOUQUET);
for (const id of SECRET_CHAIN_IDS) knownClaims.add(`secret:${id}`);
for (const id of RECIPE_IDS) {
  knownClaims.add(`perfume:recipe:${id}`);
  knownClaims.add(`perfume:master:${id}`);
}
for (const { id } of COMMISSIONS) knownClaims.add(`perfume:commission:${id}`);
for (const item of MUSEUM_ITEMS) knownClaims.add(`donation:${item.id}`);

/** The claim ids read from storage: strings of known milestones, no repeats. */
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

// The crop milestones the mastery records have reached, as claims like
// "farm:<crop>:5".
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

/** Perfumery claims: Hustle XP for each recipe discovered and for mastering
 * it, Fame XP for each commission handed in (only while a bottle still
 * qualifies, so a forged list pays nothing). */
function perfumeryMilestones(
  journal: PerfumeryJournal | undefined,
): HobbyMilestone[] {
  journal = cleanPerfumery(journal);
  if (!journal) return [];
  return [
    ...RECIPE_IDS.flatMap((id): HobbyMilestone[] => {
      const entry = journal.recipes[id];
      if (!entry) return [];
      return [
        { id: `perfume:recipe:${id}`, xp: 15, ladder: "hustle" },
        ...(entry.brews >= MASTER_BREWS
          ? [{ id: `perfume:master:${id}`, xp: 25, ladder: "hustle" as const }]
          : []),
      ];
    }),
    ...COMMISSIONS.flatMap(({ id }): HobbyMilestone[] =>
      journal.commissions.includes(id) && commissionReady(journal, id)
        ? [{ id: `perfume:commission:${id}`, xp: 40, ladder: "fame" }]
        : [],
    ),
  ];
}

/** Every milestone the records have earned so far, paid or not (Hustle for
 * crops, bouquet, restorations and finds; Fame for museum donations). */
export function earnedHobbyMilestones(save: HobbyRecords): HobbyMilestone[] {
  const eligible = new Set(eligibleMuseumItems(save).map((item) => item.id));
  return [
    ...cropMilestones("farm", CROP_IDS, save.farm.mastery),
    ...cropMilestones("garden", GARDEN_CROP_IDS, save.garden.mastery),
    ...(save.garden.arrangedBouquet
      ? [{ id: FIRST_BOUQUET, xp: 20, ladder: "hustle" as const }]
      : []),
    ...(save.restoration?.stage === "finished"
      ? [
          {
            id: ANTIQUE_RESTORATION_CLAIM,
            xp: ANTIQUE_RESTORATION_XP,
            ladder: "hustle" as const,
          },
        ]
      : []),
    ...(save.cabinetRestoration?.stage === "finished"
      ? [
          {
            id: CABINET_RESTORATION_CLAIM,
            xp: ANTIQUE_RESTORATION_XP,
            ladder: "hustle" as const,
          },
        ]
      : []),
    ...save.finds.flatMap((id): HobbyMilestone[] =>
      knownClaims.has(`find:${id}`)
        ? [{ id: `find:${id}`, xp: FIND_XP, ladder: "hustle" }]
        : [],
    ),
    ...SECRET_CHAIN_IDS.flatMap((id): HobbyMilestone[] =>
      save.secretChains?.steps[id] === SECRET_CHAINS[id].stops.length
        ? [{ id: `secret:${id}`, xp: 50, ladder: "fame" }]
        : [],
    ),
    ...perfumeryMilestones(save.perfumery),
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
  const mastery = mergeCropMastery(
    base.farm.mastery,
    incoming.farm.mastery,
    CROP_IDS,
  );
  const gardenMastery = mergeCropMastery(
    base.garden.mastery,
    incoming.garden.mastery,
    GARDEN_CROP_IDS,
  );
  // Harvest receipts pay each harvest into the pantry and consume its plot
  // once, however many tabs or devices saw it.
  const farmSide = mergeLedger(
    {
      plots: base.farm.plots,
      stock: base.farm.groceries,
      receipts: base.farm.harvests,
    },
    {
      plots: incoming.farm.plots,
      stock: incoming.farm.groceries,
      receipts: incoming.farm.harvests,
    },
    (plot) => ({ ...plot, crop: null, plantedAt: 0, wateredAt: null }),
  );
  const gardenSide = mergeLedger(
    {
      plots: base.garden.plots,
      stock: base.garden.produce,
      receipts: base.garden.harvests,
    },
    {
      plots: incoming.garden.plots,
      stock: incoming.garden.produce,
      receipts: incoming.garden.harvests,
    },
    (plot) => ({
      ...plot,
      crop: null,
      plantedAt: 0,
      wateredAt: null,
      growthMs: 0,
    }),
  );
  const farmSame =
    mastery === base.farm.mastery &&
    farmSide.receipts === base.farm.harvests &&
    farmSide.plots === base.farm.plots;
  const arrangedBouquet =
    base.garden.arrangedBouquet ?? incoming.garden.arrangedBouquet;
  const gardenSame =
    arrangedBouquet === base.garden.arrangedBouquet &&
    gardenMastery === base.garden.mastery &&
    gardenSide.receipts === base.garden.harvests &&
    gardenSide.plots === base.garden.plots;
  if (farmSame && gardenSame) return base;
  return {
    ...base,
    farm: {
      ...base.farm,
      mastery,
      plots: farmSide.plots,
      groceries: farmSide.stock,
      harvests: farmSide.receipts,
    },
    garden: {
      ...base.garden,
      mastery: gardenMastery,
      plots: gardenSide.plots,
      produce: gardenSide.stock,
      harvests: gardenSide.receipts,
      ...(arrangedBouquet ? { arrangedBouquet } : {}),
    },
  };
}

/** Merge the permanent records together while preserving the base inventory.
 * `known(game, id)` says whether the server already holds a receipt. */
export function mergeHobbyRecords<T extends HobbyRecords>(
  base: T,
  incoming: HobbyRecords,
  known?: KnownHobbyReceipt,
): T {
  // Harvest reconciliation caps a receipt by the incoming stock. Restore
  // spends that will be replayed, so a freshly harvested crop used in the
  // same upload remains available for the corresponding validated receipt.
  const cropSource = missingPerfumeryRuns(incoming.perfumery, base.perfumery)
    ? refundPerfumeryRuns(
        refundCraftRuns(
          refundCookingRuns(
            incoming,
            base.cooking,
            incoming.cooking,
            known ? (id) => known("home-cooking", id) : undefined,
          ),
          base.crafts,
          incoming.crafts,
          known ? (id) => known("crafting", id) : undefined,
        ),
        base.perfumery,
      )
    : incoming;
  const crops = mergeCropRecords(
    mergeRestorationProjects(base, incoming),
    cropSource,
  );
  const fishJournal = mergeFishJournals(
    crops.fishJournal,
    incoming.fishJournal,
  );
  const pet = mergePetRecords(crops.pet, incoming.pet);
  const finds = mergeFinds(crops.finds, incoming.finds);
  const strainCollection = mergeStrainCollections(
    crops.strainCollection,
    incoming.strainCollection,
  );
  const secretChains = mergeSecretJournals(
    crops.secretChains,
    incoming.secretChains,
  );
  const merged =
    secretChains === crops.secretChains &&
    fishJournal === crops.fishJournal &&
    pet === crops.pet &&
    finds === crops.finds &&
    strainCollection === crops.strainCollection
      ? crops
      : {
          ...crops,
          fishJournal,
          pet,
          finds,
          strainCollection,
          ...(secretChains ? { secretChains } : {}),
        };
  const cooked = mergeCookingSave(
    merged,
    incoming.cooking,
    known ? (id) => known("home-cooking", id) : undefined,
  );
  return mergeMuseumDonations(
    mergePerfumerySave(
      mergeCraftSave(
        cooked,
        incoming.crafts,
        known ? (id) => known("crafting", id) : undefined,
      ),
      incoming.perfumery,
    ),
    incoming,
  );
}

/** Reconcile the accepted journal and pantry, then replay only edits made
 * after this upload. A server-refused receipt must never become eligible again. */
export function rebaseHobbyMaterials<T extends HobbyRecords>(
  uploaded: T,
  current: T,
  accepted: T,
): T {
  if (current === accepted) return current;
  const refunded = refundPerfumeryRuns(
    refundCraftRuns(
      refundCookingRuns(current, uploaded.cooking, current.cooking),
      uploaded.crafts,
      current.crafts,
    ),
    uploaded.perfumery,
  );
  const groceries = { ...accepted.farm.groceries };
  const produce = { ...accepted.garden.produce };
  for (const crop of CROP_IDS)
    groceries[crop] = Math.max(
      0,
      groceries[crop] +
        refunded.farm.groceries[crop] -
        uploaded.farm.groceries[crop],
    );
  for (const crop of GARDEN_CROP_IDS)
    produce[crop] = Math.max(
      0,
      produce[crop] +
        refunded.garden.produce[crop] -
        uploaded.garden.produce[crop],
    );
  const cookingCheckpoint = historyCheckpoint(
    accepted.cooking.sequence,
    accepted.cooking.history,
  );
  const craftCheckpoint = historyCheckpoint(
    accepted.crafts.sequence,
    accepted.crafts.history,
  );
  const handledRecipes = new Set(
    (uploaded.cooking.history ?? []).map((entry) => entry.id),
  );
  const handledCrafts = new Set(
    (uploaded.crafts.history ?? []).map((entry) => entry.id),
  );
  for (const entry of current.cooking.history ?? [])
    if (expiredReceipt(entry, cookingCheckpoint)) handledRecipes.add(entry.id);
  for (const entry of current.crafts.history ?? [])
    if (expiredReceipt(entry, craftCheckpoint)) handledCrafts.add(entry.id);
  const pots = rebaseCraftPots(uploaded.pots, refunded.pots, accepted.pots);
  const cooked = mergeCookingSave(
    {
      ...current,
      cooking: accepted.cooking,
      crafts: accepted.crafts,
      perfumery: accepted.perfumery,
      pots,
      pottery: pots.at(-1) ?? null,
      farm: { ...current.farm, groceries },
      garden: { ...current.garden, produce },
    },
    current.cooking,
    (id) => handledRecipes.has(id),
  );
  const reconciled = mergePerfumerySave(
    mergeCraftSave(cooked, current.crafts, (id) => handledCrafts.has(id)),
    current.perfumery,
    new Set(uploaded.perfumery?.receipts?.map((entry) => entry.id)),
  );
  if (reconciled.pots.length <= SHELF_CAP) return reconciled;
  const kept = reconciled.pots.slice(-SHELF_CAP);
  return { ...reconciled, pots: kept, pottery: kept.at(-1) ?? null };
}

/** An ordinary stale upload may have missed material consumption. Keep the
 * cloud pantry for conflicting runs and replay only the incoming receipts.
 * `hobbiesOnly` is an upload that carries only hobby records, so the incoming
 * pet is merged over the stored one rather than the other way round. */
export function mergeHobbyUpload<T extends HobbyRecords>(
  stored: T,
  incoming: T,
  hobbiesOnly: boolean,
  known?: KnownHobbyReceipt,
): T {
  const pet = known
    ? mergeUploadedPet(stored.pet, incoming.pet, (id) => known("pet-show", id))
    : mergePetRecords(
        hobbiesOnly ? stored.pet : incoming.pet,
        hobbiesOnly ? incoming.pet : stored.pet,
      );
  const knownCooking = known
    ? (id: string) => known("home-cooking", id)
    : undefined;
  const knownCraft = known ? (id: string) => known("crafting", id) : undefined;
  if (hobbiesOnly)
    return mergeHobbyRecords({ ...stored, pet }, { ...incoming, pet }, known);
  // Reconstruct from the canonical pantry whenever the two ledgers differ.
  // Harvest receipts replay before cooking, crafting and perfumery, so a new
  // brew can use a crop harvested in the same upload. Existing debits stay paid.
  if (
    missingPerfumeryRuns(incoming.perfumery, stored.perfumery) ||
    missingPerfumeryRuns(stored.perfumery, incoming.perfumery) ||
    JSON.stringify(stored.perfumery?.receipts) !==
      JSON.stringify(incoming.perfumery?.receipts)
  ) {
    const base = {
      ...incoming,
      cooking: stored.cooking,
      crafts: stored.crafts,
      perfumery: stored.perfumery,
      pots: stored.pots,
      pottery: stored.pottery,
      pet,
      farm: {
        ...incoming.farm,
        groceries: stored.farm.groceries,
        harvests: stored.farm.harvests,
      },
      garden: {
        ...incoming.garden,
        produce: stored.garden.produce,
        harvests: stored.garden.harvests,
      },
    };
    return mergeHobbyRecords(
      mergeHobbyRecords(base, { ...stored, pet }, known),
      { ...incoming, pet },
      known,
    );
  }
  const merged = mergeHobbyRecords(
    { ...incoming, pet },
    { ...stored, pet, perfumery: incoming.perfumery },
  );
  const cookingCheckpoint = historyCheckpoint(
    stored.cooking.sequence,
    stored.cooking.history,
  );
  const craftCheckpoint = historyCheckpoint(
    stored.crafts.sequence,
    stored.crafts.history,
  );
  // A device older than the retained receipt window cannot safely reconstruct
  // old material consumption. Preserve the canonical pantry and replay only
  // the still-unaccepted IDs; other ordinary incoming fields still upload.
  if (
    incoming.cooking.sequence < cookingCheckpoint ||
    incoming.crafts.sequence < craftCheckpoint
  ) {
    const base = {
      ...incoming,
      cooking: stored.cooking,
      crafts: stored.crafts,
      pots: stored.pots,
      pottery: stored.pottery,
      pet,
      farm: { ...incoming.farm, groceries: stored.farm.groceries },
      garden: { ...incoming.garden, produce: stored.garden.produce },
    };
    return mergeHobbyRecords(
      mergeHobbyRecords(base, { ...stored, pet }),
      { ...incoming, pet },
      known,
    );
  }
  const olderNovel =
    (!!knownCooking &&
      incoming.cooking.history?.some(
        (entry) =>
          entry.sequence <= cookingCheckpoint && !knownCooking(entry.id),
      )) ||
    (!!knownCraft &&
      incoming.crafts.history?.some(
        (entry) => entry.sequence <= craftCheckpoint && !knownCraft(entry.id),
      ));
  if (
    !olderNovel &&
    !missingCookingRuns(stored.cooking, merged.cooking) &&
    !missingCraftRuns(stored.crafts, merged.crafts)
  )
    return merged;
  const refunded = refundCraftRuns(
    refundCookingRuns(incoming, stored.cooking, incoming.cooking, knownCooking),
    stored.crafts,
    incoming.crafts,
    knownCraft,
  );
  const restored = subtractCraftRuns(
    subtractCookingRuns(refunded, stored.cooking, incoming.cooking),
    stored.crafts,
    incoming.crafts,
  );
  const base = {
    ...restored,
    cooking: stored.cooking,
    crafts: stored.crafts,
    pet,
  };
  const reconciled = mergeHobbyRecords(
    mergeHobbyRecords(base, { ...stored, pet }),
    { ...incoming, pet },
    known,
  );
  if (reconciled.pots.length <= SHELF_CAP) return reconciled;
  const pots = reconciled.pots.slice(-SHELF_CAP);
  return { ...reconciled, pots, pottery: pots.at(-1) ?? null };
}

/** The completion receipts in a validated journal are the scored activities
 * eligible for a server award. The server records each ID with the same write. */
export const HOBBY_SCORE_GAMES = [
  "pet-show",
  "home-cooking",
  "crafting",
] as const;
/** A score-bearing receipt: `practice` marks the one free first-run recipe
 * (cooking "practice", crafting "paper-star"). */
export type HobbyScoreReceipt = {
  id: string;
  game: (typeof HOBBY_SCORE_GAMES)[number];
  practice?: true;
  score: number;
  sequence: number;
  confirmed?: true;
  accountPending?: true;
};
/** Every score receipt across pet shows, cooking and crafting. */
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

/** Which games' free practice run has already been completed. With
 * `beforeAccount`, practice receipts still waiting on the account do not
 * count, so they can still be graded when the account confirms. */
export function freeHobbyPractices(
  save: HobbyRecords,
  beforeAccount = false,
): Set<HobbyScoreReceipt["game"]> {
  const practiced = new Set<HobbyScoreReceipt["game"]>();
  const pendingRecipes = beforeAccount
    ? (save.cooking.history ?? []).filter(
        (entry) =>
          entry.recipe === "practice" &&
          entry.accountPending &&
          !entry.confirmed,
      ).length
    : 0;
  if ((save.cooking.records.practice?.completed ?? 0) > pendingRecipes)
    practiced.add("home-cooking");
  const pendingCrafts = beforeAccount
    ? (save.crafts.history ?? []).filter(
        (entry) =>
          entry.recipe === "paper-star" &&
          entry.accountPending &&
          !entry.confirmed,
      ).length
    : 0;
  if ((save.crafts.records["paper-star"]?.crafted ?? 0) > pendingCrafts)
    practiced.add("crafting");
  return practiced;
}

/** The server calls this only in the same revision as accepted scores. */
export function confirmHobbyScores<T extends HobbyRecords>(save: T): T {
  const pet = save.pet;
  const showHistory = confirmEveryReceipt(pet?.training.showHistory);
  const history = confirmEveryReceipt(save.cooking.history);
  const craftHistory = confirmEveryReceipt(save.crafts.history);
  if (
    showHistory === pet?.training.showHistory &&
    history === save.cooking.history &&
    craftHistory === save.crafts.history
  )
    return save;
  return {
    ...save,
    pet:
      pet && showHistory
        ? { ...pet, training: { ...pet.training, showHistory } }
        : pet,
    cooking:
      history === save.cooking.history
        ? save.cooking
        : { ...save.cooking, history },
    crafts:
      craftHistory === save.crafts.history
        ? save.crafts
        : { ...save.crafts, history: craftHistory },
  };
}

/** Whether the server already holds the receipt `id` for `game`. */
export type KnownHobbyReceipt = (game: string, id: string) => boolean;
