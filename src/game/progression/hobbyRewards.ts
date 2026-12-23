// Reconcile permanent hobby claims with the XP and rank rewards in a local save.
import { earnedHobbyMilestones } from "./hobbyMilestones.ts";
import { addXp, type Progression } from "./progression.ts";
import { earn } from "../wallet.ts";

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
