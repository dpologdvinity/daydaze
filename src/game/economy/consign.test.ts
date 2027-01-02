// Tests for Gallery 44 pottery consignment rules: pricing, deterministic sale
// timing, future-timestamp handling, slot caps, daily allowance rollover, and
// MAX_COINS overflow skipping.
import assert from "node:assert/strict";
import test from "node:test";
import { freshClay, type FiredPot } from "../minigames/pottery.ts";
import {
  askingPrice,
  cleanConsigned,
  collectConsigned,
  CONSIGN_FULL_PAY_SALES,
  CONSIGN_SLOTS,
  consignPot,
  isSold,
  MAX_COINS,
  MIN_SALE_MS,
  SALE_SPAN_MS,
  sellsAt,
  soldCount,
  type ConsignedSave,
  type Consignment,
} from "./consign.ts";

const MS_PER_DAY = 86_400_000;
const DAY_100 = 100 * MS_PER_DAY + 12 * 3_600_000;

function makePot(
  target: FiredPot["target"],
  score: number,
  glaze = "#68b5a4",
): FiredPot {
  return { clay: freshClay(), target, glaze, score };
}

function makePiece(
  listedAt: number,
  price: number,
  target: FiredPot["target"] = "vase",
): Consignment {
  return { pot: makePot(target, 100), listedAt, price };
}

test("askingPrice scales by target and score without depending on glaze", () => {
  assert.equal(askingPrice(makePot("mug", 0)), 10);
  assert.equal(askingPrice(makePot("mug", 7)), 12);
  assert.equal(askingPrice(makePot("mug", 100)), 40);
  assert.equal(askingPrice(makePot("bowl", 0)), 15);
  assert.equal(askingPrice(makePot("bowl", 100)), 60);
  assert.equal(askingPrice(makePot("vase", 0)), 20);
  assert.equal(askingPrice(makePot("vase", 100, "#d58256")), 80);
  assert.equal(askingPrice(makePot("vase", 100, "#456c96")), 80);
});

test("sellsAt is deterministic from listedAt and stays within 30–90 minutes", () => {
  for (let i = 0; i < 200; i++) {
    const listedAt = DAY_100 + i * 7919;
    const piece = makePiece(listedAt, 50);
    const at = sellsAt(piece, listedAt);
    assert.equal(at, sellsAt(piece, listedAt));
    assert.equal(at, sellsAt(piece, listedAt + 10_000_000));
    assert.ok(at >= listedAt + MIN_SALE_MS, `too early: ${at - listedAt}`);
    assert.ok(
      at < listedAt + MIN_SALE_MS + SALE_SPAN_MS,
      `too late: ${at - listedAt}`,
    );
    assert.equal(isSold(piece, at - 1), false);
    assert.equal(isSold(piece, at), true);
  }
});

test("future listedAt is read as now so a rolled-back clock never sells early", () => {
  const futureListed = DAY_100 + 10 * 60_000;
  const piece = makePiece(futureListed, 60);
  const atNow = sellsAt(piece, DAY_100);
  assert.ok(atNow >= DAY_100 + MIN_SALE_MS);
  assert.ok(atNow < DAY_100 + MIN_SALE_MS + SALE_SPAN_MS);
  assert.equal(isSold(piece, DAY_100), false);
  // Once the clock catches up, the sale time anchors to listedAt again.
  assert.equal(sellsAt(piece, futureListed), sellsAt(piece, futureListed + 1));
  assert.equal(isSold(piece, sellsAt(piece, futureListed)), true);
});

test("consignPot moves pot off shelf immutably and rejects full or invalid index", () => {
  const pots = [
    makePot("mug", 50),
    makePot("bowl", 80),
    makePot("vase", 100),
    makePot("mug", 90),
  ];
  const empty: ConsignedSave = { pieces: [], day: 0, collected: 0 };

  assert.equal(consignPot(pots, empty, -1, DAY_100), null);
  assert.equal(consignPot(pots, empty, 1.5, DAY_100), null);
  assert.equal(consignPot(pots, empty, pots.length, DAY_100), null);

  let currentPots: FiredPot[] = pots;
  let consigned = empty;
  for (let i = 0; i < CONSIGN_SLOTS; i++) {
    const res = consignPot(currentPots, consigned, 0, DAY_100 + i * 1000);
    assert.ok(res);
    assert.equal(res.pots.length, currentPots.length - 1);
    assert.equal(res.consigned.pieces.length, i + 1);
    assert.equal(res.piece.listedAt, DAY_100 + i * 1000);
    assert.equal(res.piece.price, askingPrice(currentPots[0]));
    currentPots = res.pots;
    consigned = res.consigned;
  }

  // Original inputs untouched
  assert.equal(pots.length, 4);
  assert.equal(empty.pieces.length, 0);
  // Slot cap enforced
  assert.equal(consignPot(currentPots, consigned, 0, DAY_100 + 9999), null);
});

test("soldCount counts only sold pieces", () => {
  const sold = makePiece(DAY_100, 40);
  const unsold = makePiece(DAY_100 + 2 * 3_600_000, 50);
  const saved: ConsignedSave = {
    pieces: [sold, unsold],
    day: 100,
    collected: 0,
  };
  const afterOne = sellsAt(sold, DAY_100);
  assert.equal(soldCount(saved, DAY_100), 0);
  assert.equal(soldCount(saved, afterOne), 1);
});

test("collectConsigned pays oldest first, resets daily allowance on UTC rollover, and pays once", () => {
  const older = makePiece(DAY_100 - 4 * 3_600_000, 80);
  const newer = makePiece(DAY_100 - 3 * 3_600_000, 60);
  const pending = makePiece(DAY_100, 40);

  // 5 already collected today -> 1 full-price slot left (CONSIGN_FULL_PAY_SALES = 6)
  const saved: ConsignedSave = {
    pieces: [newer, pending, older],
    day: 100,
    collected: CONSIGN_FULL_PAY_SALES - 1,
  };

  const first = collectConsigned(saved, 100, DAY_100);
  assert.equal(first.collected.length, 2);
  assert.equal(first.collected[0], older);
  assert.equal(first.collected[1], newer);
  // older pays full 80, newer pays half 30
  assert.equal(first.coinsEarned, 80 + 30);
  assert.equal(first.kept.length, 1);
  assert.equal(first.kept[0], pending);
  assert.equal(first.consigned.day, 100);
  assert.equal(first.consigned.collected, CONSIGN_FULL_PAY_SALES + 1);

  // Calling again pays nothing
  const second = collectConsigned(first.consigned, 210, DAY_100);
  assert.equal(second.coinsEarned, 0);
  assert.equal(second.collected.length, 0);
  assert.equal(second.kept.length, 1);

  // Next UTC day resets allowance
  const nextDay = DAY_100 + MS_PER_DAY;
  const third = collectConsigned(second.consigned, 210, nextDay);
  assert.equal(third.coinsEarned, 40);
  assert.equal(third.consigned.day, 101);
  assert.equal(third.consigned.collected, 1);
  assert.equal(third.kept.length, 0);
});

test("collectConsigned skips pieces exceeding MAX_COINS without using allowance and still pays smaller ones", () => {
  const big = makePiece(DAY_100 - 4 * 3_600_000, 80);
  const small = makePiece(DAY_100 - 3 * 3_600_000, 40);

  // At MAX_COINS - 40, big (80) cannot fit; small (40) fits and gets paid.
  const saved: ConsignedSave = {
    pieces: [big, small],
    day: 100,
    collected: CONSIGN_FULL_PAY_SALES - 1,
  };
  const res = collectConsigned(saved, MAX_COINS - 40, DAY_100);
  assert.equal(res.coinsEarned, 40);
  assert.deepEqual(res.collected, [small]);
  assert.deepEqual(res.kept, [big]);
  assert.equal(res.consigned.collected, CONSIGN_FULL_PAY_SALES);

  // Half-price case: already at allowance, two 80-coin pieces -> half price is 40, fits once.
  const halfSaved: ConsignedSave = {
    pieces: [
      makePiece(DAY_100 - 4 * 3_600_000, 80),
      makePiece(DAY_100 - 3 * 3_600_000, 80),
    ],
    day: 100,
    collected: CONSIGN_FULL_PAY_SALES,
  };
  const halfRes = collectConsigned(halfSaved, MAX_COINS - 40, DAY_100);
  assert.equal(halfRes.coinsEarned, 40);
  assert.equal(halfRes.collected.length, 1);
  assert.equal(halfRes.kept.length, 1);
  assert.equal(halfRes.consigned.collected, CONSIGN_FULL_PAY_SALES + 1);
});

test("cleanConsigned keeps valid entries, drops invalid rows, and caps slots", () => {
  const pot = makePot("bowl", 80);
  assert.deepEqual(cleanConsigned(null), { pieces: [], day: 0, collected: 0 });
  assert.deepEqual(cleanConsigned([]), { pieces: [], day: 0, collected: 0 });
  const cleaned = cleanConsigned({
    pieces: [
      { pot, listedAt: DAY_100, price: 50, extra: 1 },
      { pot, listedAt: -1, price: 50 },
      { pot, listedAt: DAY_100, price: 50 },
      { pot, listedAt: DAY_100, price: 50 },
      { pot, listedAt: DAY_100, price: 50 },
    ],
    day: 100,
    collected: 2,
  });
  assert.equal(cleaned.pieces.length, CONSIGN_SLOTS);
  assert.equal(cleaned.day, 100);
  assert.equal(cleaned.collected, 2);
});
