// scorePrize grades the real score; a coin multiplier (Runway night) changes
// only what the grade pays, never the grade or the saved best.
import assert from "node:assert/strict";
import test from "node:test";
import { NO_CHALLENGES, type ChallengeSave } from "../economy/challenges.ts";
import { BEST_BONUS, type Bests } from "../economy/prizes.ts";
import { payoutFor } from "../economy/wallet.ts";
import { freshProgression, type Progression } from "./progression.ts";
import { applyPrize, scorePrize } from "./prizeRewards.ts";

const save: {
  progression: Progression;
  coins: number;
  bests: Bests;
  challenges: ChallengeSave;
} = {
  progression: freshProgression(),
  coins: 0,
  bests: {},
  challenges: NO_CHALLENGES,
};

test("a coin multiplier doubles the pay but not the grade or the best", () => {
  const plain = scorePrize(save, "fit-check", 43, 0);
  const night = scorePrize(save, "fit-check", 43, 0, 2);
  assert.ok(plain && night);
  assert.equal(night.prize.grade, "C");
  assert.equal(night.prize.score, 43);
  assert.equal(night.prize.coins, plain.prize.coins * 2);
  assert.equal(plain.prize.coins, payoutFor("C") + BEST_BONUS);
  const paid = applyPrize(save, "fit-check", night);
  assert.equal(paid.bests["fit-check"], 43);
  assert.equal(paid.coins, night.prize.coins + night.daily);
});
