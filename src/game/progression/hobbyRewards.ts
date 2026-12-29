// Reconcile permanent hobby claims with the XP and rank rewards in a local save:
// pay the milestones a save has earned but not yet claimed, re-grade scores a
// merge brought in, and take the account's authoritative prize state. Pure;
// the milestone rules are in hobbyMilestones.ts, the XP ladder in progression.ts.
import {
  earnedHobbyMilestones,
  earnedHobbyScores,
  freeHobbyPractices,
  HOBBY_SCORE_GAMES,
} from "./hobbyMilestones.ts";
import { addXp, type Progression } from "./progression.ts";
import { earn } from "../economy/wallet.ts";
import { applyPrize, scorePrize } from "./prizeRewards.ts";
import type { Bests } from "../economy/prizes.ts";
import type { ChallengeSave } from "../economy/challenges.ts";

// A save with the hobby records milestones read, plus its progression and
// wallet. `hobbyCoins` is set once the account owns the hobby rewards.
type Rewardable = Parameters<typeof earnedHobbyMilestones>[0] & {
  progression: Progression;
  coins: number;
  hobbyCoins?: number;
};

/** The save with every earned, not yet claimed milestone paid: its ladder XP,
 * any rank coins, and the claim ids added to `progression.hobbies`. Unchanged
 * while a signup is pending or an account owns the rewards (`hobbyCoins` set). */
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

/** The base tab has already paid the completions it recorded. Regrade only
 * newly incorporated receipts against that tab's bests and daily claims. */
export function payMergedHobbyScores<
  T extends Rewardable &
    Parameters<typeof earnedHobbyScores>[0] & {
      bests: Bests;
      challenges: ChallengeSave;
    },
>(base: T, merged: T, now: number): T {
  if (base.hobbyCoins !== undefined) return merged;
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

/** Takes the account's hobby prize state into a local save. Coins and personal
 * bests only rise (unless `authoritative`, when the server's bests replace the
 * local hobby ones, even by removing them); other games' bests, unrelated
 * local earnings and spending and other challenges are kept. Returns the same
 * save when nothing changes. */
export function adoptHobbyPrizeState<
  T extends {
    coins: number;
    hobbyCoins?: number;
    bests: Bests;
    challenges: ChallengeSave;
  },
>(
  save: T,
  server: Pick<T, "bests" | "challenges"> & { hobbyCoins: number },
  authoritative = false,
): T {
  const acknowledged = save.hobbyCoins ?? 0;
  const hobbyCoins = Math.max(acknowledged, server.hobbyCoins);
  const coins = earn(save.coins, hobbyCoins - acknowledged);
  const bests = { ...save.bests };
  for (const game of HOBBY_SCORE_GAMES) {
    const best = server.bests[game];
    if (best === undefined) {
      if (authoritative) delete bests[game];
    } else
      bests[game] = authoritative ? best : Math.max(bests[game] ?? best, best);
  }
  const day = Math.max(save.challenges.day, server.challenges.day);
  const isHobby = (game: string) =>
    HOBBY_SCORE_GAMES.some((hobby) => hobby === game);
  const challenges = {
    day,
    done: [
      ...new Set([
        ...(save.challenges.day === day
          ? save.challenges.done.filter(
              (game) => !authoritative || !isHobby(game),
            )
          : []),
        ...(server.challenges.day === day
          ? server.challenges.done.filter(isHobby)
          : []),
      ]),
    ],
  };
  if (
    save.hobbyCoins === hobbyCoins &&
    coins === save.coins &&
    JSON.stringify(bests) === JSON.stringify(save.bests) &&
    JSON.stringify(challenges) === JSON.stringify(save.challenges)
  )
    return save;
  return { ...save, coins, hobbyCoins, bests, challenges };
}
