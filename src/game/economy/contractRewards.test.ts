// The normal activity payout and guest contract bonus commit as one save change.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createDefaultSave } from "../save.ts";
import { chooseContract, newContractSession } from "./contractSession.ts";
import { contractBonusFor, settleContractPrize } from "./contractRewards.ts";
import { scorePrize } from "../progression/prizeRewards.ts";
import { PRIZE_TABLES } from "./prizes.ts";

test("guest bonus is paid on an accepted real result only once; account board stays authoritative", () => {
  const base = createDefaultSave("Mango");
  const board = newContractSession(42);
  const offer = board.board.contracts[0];
  const save = { ...base, contracts: chooseContract(board, offer.id) };
  const result = scorePrize(
    save,
    offer.game,
    PRIZE_TABLES[offer.game].grades[0],
    1,
  );
  assert.ok(result);
  assert.equal(
    contractBonusFor(save.contracts, offer.game, result.prize.grade, false),
    offer.xp.amount,
  );
  assert.equal(
    contractBonusFor(save.contracts, offer.game, result.prize.grade, true),
    0,
  );
  const guest = settleContractPrize(save, offer.game, result, 1, false);
  const account = settleContractPrize(save, offer.game, result, 1, true);
  assert.equal(account.contracts, save.contracts);
  assert.equal(guest.contracts?.accepted, null);
  assert.equal(
    guest.progression.xp[offer.ladder],
    account.progression.xp[offer.ladder] + offer.xp.amount,
  );
  assert.equal(
    contractBonusFor(guest.contracts, offer.game, result.prize.grade, false),
    0,
  );
  const again = settleContractPrize(guest, offer.game, result, 2, false);
  assert.equal(again.contracts?.lastCompleted, offer.game);
  assert.equal(again.contracts?.board.serial, guest.contracts?.board.serial);
  const initial = settleContractPrize(base, offer.game, result, 1, false);
  assert.equal(initial.contracts?.history[offer.game]?.plays, 1);
  assert.equal(
    contractBonusFor(undefined, offer.game, result.prize.grade, false),
    0,
  );
});
