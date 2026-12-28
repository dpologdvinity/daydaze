// Keep score submission, reward posting, and dismissal in sync on the prize desk.
import assert from "node:assert/strict";
import test from "node:test";
import { prizeFor } from "../../../game/economy/prizes.ts";
import {
  award,
  clearPending,
  dismissPrize,
  postPrize,
  prizeDesk,
} from "./prizeDesk.ts";

/** Other test files share this process and may leave a card or score behind. */
const clean = () =>
  prizeDesk.set({ pending: null, shown: null, queue: [], later: [] });

test("a finished game queues a score and turns it into a prize with rewards", (t) => {
  const original = prizeDesk.get();
  t.after(() => prizeDesk.set(original));
  clean();

  const prize = prizeFor("bowling", 180, 150);
  const started = performance.now();
  award("bowling", 180);
  assert.deepEqual(prizeDesk.get().pending, { game: "bowling", score: 180 });

  postPrize(prize, 30, 15);
  clearPending();
  const result = prizeDesk.get();
  assert.equal(result.pending, null);
  assert.deepEqual(result.shown, prize);
  assert.equal(result.challenge, 30);
  assert.equal(result.xp, 15);
  assert.ok(result.at >= started);
});

test("dismissing a prize and posting another clears the previous account note", (t) => {
  const original = prizeDesk.get();
  t.after(() => prizeDesk.set(original));
  clean();

  postPrize(prizeFor("bowling", 180), 30, 15);
  prizeDesk.set({ note: "Saved to your account." });
  dismissPrize();
  assert.equal(prizeDesk.get().shown, null);

  const prize = prizeFor("bowling", 120, 180);
  postPrize(prize, 0);
  const result = prizeDesk.get();
  assert.deepEqual(result.shown, prize);
  assert.equal(result.challenge, 0);
  assert.equal(result.xp, 0);
  assert.equal(result.note, "");
});

test("two scores handed in together are both paid at once, one card after the other", (t) => {
  const original = prizeDesk.get();
  t.after(() => prizeDesk.set(original));
  clean();

  award("runway", 9);
  award("fit-check", 80);
  assert.deepEqual(prizeDesk.get().pending, { game: "runway", score: 9 });
  assert.deepEqual(prizeDesk.get().queue, [{ game: "fit-check", score: 80 }]);

  // paying the first lets the second through before any card is dismissed
  // (a reload or closed tab then still keeps the fit-check coins)
  const first = postPrize(prizeFor("runway", 9), 0);
  clearPending();
  assert.deepEqual(prizeDesk.get().pending, { game: "fit-check", score: 80 });
  const second = postPrize(prizeFor("fit-check", 80), 0);
  clearPending();
  assert.equal(prizeDesk.get().pending, null);

  // the first card stays up; the second waits its turn with its own `at`
  assert.equal(prizeDesk.get().shown?.game, "runway");
  assert.equal(prizeDesk.get().at, first);
  assert.equal(prizeDesk.get().later.length, 1);
  assert.notEqual(second, first);
  dismissPrize();
  assert.equal(prizeDesk.get().shown?.game, "fit-check");
  assert.equal(prizeDesk.get().at, second);
  assert.deepEqual(prizeDesk.get().later, []);
  dismissPrize();
  assert.equal(prizeDesk.get().shown, null);
});

test("a score that earns nothing lets the next queued one through", (t) => {
  const original = prizeDesk.get();
  t.after(() => prizeDesk.set(original));
  clean();

  award("runway", 0);
  award("fit-check", 50);
  clearPending();
  assert.deepEqual(prizeDesk.get().pending, { game: "fit-check", score: 50 });
  clearPending();
  assert.equal(prizeDesk.get().pending, null);
});

test("a hobby card posted mid-queue leaves the pending scores alone", (t) => {
  const original = prizeDesk.get();
  t.after(() => prizeDesk.set(original));
  clean();

  award("runway", 9);
  award("fit-check", 80);
  postPrize(prizeFor("bowling", 1), 0, 0, "receipt-1");
  assert.deepEqual(prizeDesk.get().pending, { game: "runway", score: 9 });
  assert.equal(prizeDesk.get().queue.length, 1);
  assert.equal(prizeDesk.get().hobbyReceiptId, "receipt-1");
});
