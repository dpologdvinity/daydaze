// Reconcile permanent hobby claims with the XP and rank rewards in a local save.
import {
  earnedHobbyMilestones,
  earnedHobbyScores,
  freeHobbyPractices,
} from "./hobbyMilestones.ts";
import { addXp, type Progression } from "./progression.ts";
import { earn } from "../wallet.ts";
import { applyPrize, scorePrize } from "./prizeRewards.ts";
import type { Bests } from "../prizes.ts";
import type { ChallengeSave } from "../challenges.ts";

type Rewardable = Parameters<typeof earnedHobbyMilestones>[0] & {
  progression: Progression;
  coins: number;
};

export function payHobbyMilestones<T extends Rewardable>(save: T): T {
  const earned = earnedHobbyMilestones(save).filter(
    (milestone) => !save.progression.hobbies.includes(milestone.id),
  );
  if (!earned.length) return save;
  let { progression, coins } = save;
  for (const milestone of earned) {
    const reward = addXp(progression, milestone.ladder, milestone.xp);
    progression = reward.progression;
    coins = earn(coins, reward.coins);
  }
  return {
    ...save,
    coins,
    progression: {
      ...progression,
      hobbies: [
        ...progression.hobbies,
        ...earned.map((milestone) => milestone.id),
      ],
    },
  };
}

/** The base tab has already paid the completions it recorded. Regrade only
 * newly incorporated receipts against that tab's bests and daily claims. */
export function payMergedHobbyScores<
  T extends Rewardable &
    Parameters<typeof earnedHobbyScores>[0] & {
      bests: Bests;
      challenges: ChallengeSave;
    },
>(base: T, merged: T, now: number): T {
  const existing = new Set(
    earnedHobbyScores(base).map((entry) => `${entry.game}:${entry.id}`),
  );
  let paid = merged;
  const practiced = freeHobbyPractices(base);
  for (const entry of earnedHobbyScores(merged)) {
    if (existing.has(`${entry.game}:${entry.id}`)) continue;
    if (entry.practice) {
      if (practiced.has(entry.game)) continue;
      practiced.add(entry.game);
    }
    const prize = scorePrize(paid, entry.game, entry.score, now);
    if (prize) paid = applyPrize(paid, entry.game, prize);
  }
  return paid;
}
