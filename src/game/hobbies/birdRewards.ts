// Local guest birdwatching rewards stay separate from account journal merging.
import type { BirdJournal } from "./birdwatching.ts";
import { addXp, type Progression } from "../progression/progression.ts";
import { earn } from "../economy/wallet.ts";

/** Guest-only local Fame, once per species. Account photos remain private records. */
export function rewardBirdDiscoveries<
  T extends {
    birdJournal?: BirdJournal;
    progression: Progression;
    coins: number;
  },
>(save: T, before: BirdJournal, guest: boolean): T {
  if (!guest) return save;
  const count = (save.birdJournal ?? []).filter(
    (entry) => !before.some((old) => old.id === entry.id),
  ).length;
  if (!count) return save;
  const reward = addXp(save.progression, "fame", count * 15);
  return {
    ...save,
    progression: reward.progression,
    coins: earn(save.coins, reward.coins),
  };
}
