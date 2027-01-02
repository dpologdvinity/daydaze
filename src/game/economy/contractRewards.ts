// Connect guest short contracts to the normal prize settlement. Account
// boards and bonus XP arrive independently via authenticated progress replies.
import type { SaveV1 } from "../save.ts";
import {
  applyPrize,
  rewardXp,
  type ScoredPrize,
} from "../progression/prizeRewards.ts";
import { meetsGoal } from "./contracts.ts";
import {
  finishContractGame,
  newContractSession,
  type ContractSession,
} from "./contractSession.ts";
import type { PrizeGame } from "./prizes.ts";
import type { PayGrade } from "./wallet.ts";

/** The bonus displayed on the guest prize card, based on the same goal as settlement. */
export function contractBonusFor(
  state: ContractSession | undefined,
  game: PrizeGame,
  grade: PayGrade,
  accountBound: boolean,
): number {
  if (!state || accountBound) return 0;
  const accepted = state.board.contracts.find(
    (offer) => offer.id === state.accepted && offer.game === game,
  );
  return accepted && meetsGoal(accepted.goal, grade) ? accepted.xp.amount : 0;
}

/** Normal prize + contract completion persist together; account bonus is server-only. */
export function settleContractPrize(
  save: SaveV1,
  game: PrizeGame,
  prize: ScoredPrize,
  now: number,
  accountBound: boolean,
): SaveV1 {
  const paid = applyPrize(save, game, prize);
  if (accountBound) return paid;
  const contract = finishContractGame(
    save.contracts ?? newContractSession(now),
    game,
    prize.prize.grade,
  );
  const next = { ...paid, contracts: contract.state };
  return contract.completed
    ? rewardXp(next, contract.completed.xp.ladder, contract.completed.xp.amount)
    : next;
}
