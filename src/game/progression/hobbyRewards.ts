// Reconcile permanent hobby claims with the XP and rank rewards in a local save.
import { earnedHobbyMilestones } from "./hobbyMilestones.ts";
import { addXp, type Progression } from "./progression.ts";
import { earn } from "../wallet.ts";

type Rewardable = Parameters<typeof earnedHobbyMilestones>[0] & {
  progression: Progression;
  coins: number;
  hobbyCoins?: number;
};

export function payHobbyMilestones<T extends Rewardable>(
  save: T,
  signupPending = false,
): T {
  // Account rewards settle with the uploaded journal. Keep the claim unpaid
  // locally so even a first upload after an interrupted signup can settle it.
  if (signupPending || save.hobbyCoins !== undefined) return save;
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

/** Account rank rewards are cumulative. Preserve unrelated local earnings
 * and spending when a reply acknowledges new rewards. */
export function adoptHobbyPrizeState<
  T extends { coins: number; hobbyCoins?: number },
>(save: T, server: { hobbyCoins: number }): T {
  const acknowledged = save.hobbyCoins ?? 0;
  const hobbyCoins = Math.max(acknowledged, server.hobbyCoins);
  const coins = earn(save.coins, hobbyCoins - acknowledged);
  if (save.hobbyCoins === hobbyCoins && coins === save.coins) return save;
  return { ...save, coins, hobbyCoins };
}
