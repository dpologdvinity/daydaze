// Personal fishing records. A landed species is discovered at that spot and
// its heaviest catch is remembered; recording a catch again cannot add credit.
import {
  CAST_RANGE,
  FISHING_SPOTS,
  type Catch,
  type FishingSpotId,
  type Species,
} from "../minigames/fishing.ts";
import { isRecord, typedKeys } from "../core/typed.ts";

export type FishJournal = Partial<
  Record<FishingSpotId, Record<string, number>>
>;

function validWeight(value: unknown, species: Species): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0.1 &&
    value <= species.kg[1] &&
    Math.round(value * 10) / 10 === value
  );
}

/** Keep only known species in their actual waters and plausible weights. */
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

export function fishProgress(journal: FishJournal, spot: FishingSpotId) {
  const species = FISHING_SPOTS[spot].species;
  return {
    caught: species.filter((fish) => journal[spot]?.[fish.name] !== undefined)
      .length,
    total: species.length,
  };
}

/** Probability of each species biting at full casting power. A successful
 * strike is still required to land it. */
export function fullCastOdds(spot: FishingSpotId, fish: Species): number {
  const config = FISHING_SPOTS[spot];
  const max = (config.castRange ?? CAST_RANGE)[1];
  const total = config.species
    .filter((s) => s.reach <= max)
    .reduce((sum, s) => sum + s.weight, 0);
  return fish.reach <= max ? fish.weight / total : 0;
}

/** Journal records never decrease. Two snapshots of the same player's catches
 * can be combined by keeping each species' heaviest catch. */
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
