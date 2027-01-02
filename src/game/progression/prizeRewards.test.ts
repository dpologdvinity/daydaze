// scorePrize grades the real score; a coin multiplier (Runway night) changes
// only what the grade pays, never the grade or the saved best.
import assert from "node:assert/strict";
import test from "node:test";
import {
  challengesFor,
  NO_CHALLENGES,
  type ChallengeSave,
} from "../economy/challenges.ts";
import { BEST_BONUS, PRIZE_TABLES, type Bests } from "../economy/prizes.ts";
import { payoutFor } from "../economy/wallet.ts";
import {
  addXp,
  freshProgression,
  totalXp,
  type Progression,
} from "./progression.ts";
import { applyPrize, prizeXp, scorePrize } from "./prizeRewards.ts";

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

test("a concurrently claimed challenge and better score cannot repay bonuses or regress records", () => {
  const day = 20_100;
  const [first, second] = challengesFor(day);
  const now = day * 86_400_000;
  const stale = scorePrize(save, first.game, first.target, now, 2);
  assert.ok(stale);
  const better = scorePrize(
    save,
    first.game,
    PRIZE_TABLES[first.game].grades[0],
    now,
  );
  assert.ok(better);
  let newer = applyPrize(save, first.game, better);
  const other = scorePrize(newer, second.game, second.target, now);
  assert.ok(other);
  newer = applyPrize(newer, second.game, other);
  const committed = applyPrize(newer, first.game, stale);
  assert.deepEqual(committed.challenges, newer.challenges);
  assert.equal(committed.bests[first.game], newer.bests[first.game]);
  const rankCoins = addXp(
    newer.progression,
    first.ladder,
    prizeXp(stale.prize.grade, false),
  ).coins;
  assert.equal(
    committed.coins - newer.coins,
    payoutFor(stale.prize.grade) * 2 + rankCoins,
  );
  assert.equal(
    totalXp(committed.progression) - totalXp(newer.progression),
    prizeXp(stale.prize.grade, false),
  );
});

test("two different graded challenges merge receipts and a late result cannot rewind the day", () => {
  const day = 20_101;
  const [a, b] = challengesFor(day);
  const now = day * 86_400_000;
  const one = scorePrize(save, a.game, a.target, now);
  const two = scorePrize(save, b.game, b.target, now);
  assert.ok(one && two);
  const combined = applyPrize(applyPrize(save, a.game, one), b.game, two);
  assert.deepEqual(combined.challenges.done, [a.game, b.game]);
  const tomorrow = { ...combined, challenges: { day: day + 1, done: [] } };
  const late = applyPrize(tomorrow, a.game, one);
  assert.deepEqual(late.challenges, tomorrow.challenges);
});
