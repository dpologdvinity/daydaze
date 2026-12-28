// Keep score submission, reward posting, and dismissal in sync on the prize desk.
import assert from "node:assert/strict";
import test from "node:test";
import { prizeFor } from "../../../game/economy/prizes.ts";
import { award, dismissPrize, postPrize, prizeDesk } from "./prizeDesk.ts";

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
