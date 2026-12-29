// Personal fishing records. A landed species is discovered at that spot and
// its heaviest catch is remembered; recording a catch again cannot add credit.
// Pure and saved with the player, so loading (cleanFishJournal) validates every
// record against the spot's real species list.
import {
  CAST_RANGE,
  FISHING_SPOTS,
  type Catch,
  type FishingSpotId,
  type Species,
} from "../minigames/fishing.ts";
import { isRecord, typedKeys } from "../core/typed.ts";

/** Per fishing spot, each species' heaviest landed catch in kg. */
export type FishJournal = Partial<
  Record<FishingSpotId, Record<string, number>>
>;

/**
 * A plausible record weight: finite, a whole number of tenths of a kg (the game
 * rounds to a tenth), at least 0.1 and no more than the species' heaviest.
 */
function validWeight(value: unknown, species: Species): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0.1 &&
    value <= species.kg[1] &&
    Math.round(value * 10) / 10 === value
  );
}

/** Keep only known species in their actual waters and plausible weights (untrusted save data). */
export function cleanFishJournal(value: unknown): FishJournal {
  const journal: FishJournal = {};
  if (!isRecord(value)) return journal;
  for (const spot of typedKeys(FISHING_SPOTS)) {
    const records = value[spot];
    if (!isRecord(records)) continue;
    const clean: Record<string, number> = {};
    for (const fish of FISHING_SPOTS[spot].species) {
      const weight = records[fish.name];
      if (validWeight(weight, fish)) clean[fish.name] = weight;
    }
    if (Object.keys(clean).length > 0) journal[spot] = clean;
  }
  return journal;
}

/**
 * The journal after a catch: only a landed, plausible fish heavier than the
 * spot's current best for that species changes anything (else the same journal
 * comes back).
 */
export function recordFish(
  journal: FishJournal,
  spot: FishingSpotId,
  caught: Catch,
): FishJournal {
  if (caught.outcome !== "landed") return journal;
  const fish = FISHING_SPOTS[spot].species.find(
    (s) => s.name === caught.species,
  );
  if (!fish || !validWeight(caught.kg, fish)) return journal;
  const bests = journal[spot] ?? {};
  if ((bests[fish.name] ?? 0) >= caught.kg) return journal;
  return {
    ...journal,
    [spot]: { ...bests, [fish.name]: caught.kg },
  };
}

/** Species discovered at a spot, out of all the spot's species. */
export function fishProgress(journal: FishJournal, spot: FishingSpotId) {
  const species = FISHING_SPOTS[spot].species;
  return {
    caught: species.filter((fish) => journal[spot]?.[fish.name] !== undefined)
      .length,
    total: species.length,
  };
}

/**
 * Probability (0..1) that `fish` is the species that bites at full casting
 * power: its weight over the weights of every species in reach of the spot's
 * longest cast, or 0 if it lives too far out. A successful strike is still
 * required to land it.
 */
export function fullCastOdds(spot: FishingSpotId, fish: Species): number {
  const config = FISHING_SPOTS[spot];
  const max = (config.castRange ?? CAST_RANGE)[1];
  const total = config.species
    .filter((s) => s.reach <= max)
    .reduce((sum, s) => sum + s.weight, 0);
  return fish.reach <= max ? fish.weight / total : 0;
}

/**
 * Journal records never decrease. Two snapshots of the same player's catches
 * can be combined by keeping each species' heaviest catch (`incoming` is
 * re-validated catch by catch).
 */
export function mergeFishJournals(
  base: FishJournal,
  incoming: FishJournal,
): FishJournal {
  let merged = base;
  for (const spot of typedKeys(FISHING_SPOTS))
    for (const [species, kg] of Object.entries(incoming[spot] ?? {}))
      merged = recordFish(merged, spot, { species, kg, outcome: "landed" });
  return merged;
}
