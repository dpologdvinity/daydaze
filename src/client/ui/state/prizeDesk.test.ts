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

test("a finished game queues a score and turns it into a prize with rewards", (t) => {
  const original = prizeDesk.get();
  t.after(() => prizeDesk.set(original));

  const prize = prizeFor("bowling", 180, 150);
  const started = performance.now();
  award("bowling", 180);
  assert.deepEqual(prizeDesk.get().pending, { game: "bowling", score: 180 });

  postPrize(prize, 30, 15);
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

test("two scores handed in together are both paid, one card after the other", (t) => {
  const original = prizeDesk.get();
  t.after(() => prizeDesk.set(original));
  prizeDesk.set({ pending: null, shown: null, queue: [] });

  award("runway", 9);
  award("fit-check", 80);
  assert.deepEqual(prizeDesk.get().pending, { game: "runway", score: 9 });
  assert.deepEqual(prizeDesk.get().queue, [{ game: "fit-check", score: 80 }]);

  // the first card stays up: the second waits until it is dismissed
  postPrize(prizeFor("runway", 9), 0);
  assert.equal(prizeDesk.get().pending, null);
  assert.equal(prizeDesk.get().shown?.game, "runway");
  dismissPrize();
  assert.deepEqual(prizeDesk.get().pending, { game: "fit-check", score: 80 });
  assert.deepEqual(prizeDesk.get().queue, []);
});

test("a score that earns nothing lets the next queued one through", (t) => {
  const original = prizeDesk.get();
  t.after(() => prizeDesk.set(original));
  prizeDesk.set({ pending: null, shown: null, queue: [] });

  award("runway", 0);
  award("fit-check", 50);
  clearPending();
  assert.deepEqual(prizeDesk.get().pending, { game: "fit-check", score: 50 });

  // with a card still up, clearing leaves the queue for its dismissal
  prizeDesk.set({
    pending: { game: "bowling", score: 1 },
    queue: [{ game: "runway", score: 2 }],
    shown: prizeFor("bowling", 1),
  });
  clearPending();
  assert.equal(prizeDesk.get().pending, null);
  assert.deepEqual(prizeDesk.get().queue, [{ game: "runway", score: 2 }]);
});
