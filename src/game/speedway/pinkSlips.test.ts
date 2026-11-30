// Pink-slip stakes remove the wager up front and pay the opponent only on a win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { beginPinkSlip, settlePinkSlip } from "./pinkSlips.ts";

test("a valid stake leaves the garage immediately and winning adds the prize", () => {
  const race = beginPinkSlip(["quill-lite", "pebble"], "pebble", "kestrel-rs");
  assert.deepEqual(race, {
    garage: ["quill-lite"],
    stake: "pebble",
    prize: "kestrel-rs",
  });
  assert.deepEqual(settlePinkSlip(race, true), [
    "quill-lite",
    "pebble",
    "kestrel-rs",
  ]);
  assert.deepEqual(settlePinkSlip(race, false), ["quill-lite"]);
});

test("rejects starter, unowned, invalid and already owned stakes or prizes", () => {
  const garage = ["quill-lite", "pebble"];
  assert.equal(beginPinkSlip(garage, "quill-lite", "kestrel-rs"), null);
  assert.equal(beginPinkSlip(garage, "kestrel-rs", "pebble"), null);
  assert.equal(beginPinkSlip(garage, "pebble", "zip-kart"), null);
  assert.equal(beginPinkSlip(garage, "pebble", "quill-lite"), null);
});

test("winning returns the staked car as well as awarding the opponent's", () => {
  const race = beginPinkSlip(["quill-lite", "pebble"], "pebble", "kestrel-rs");
  assert.deepEqual(settlePinkSlip(race, true), [
    "quill-lite",
    "pebble",
    "kestrel-rs",
  ]);
});

test("settlement preserves cars acquired while a win is waiting to save", () => {
  const race = beginPinkSlip(["quill-lite", "pebble"], "pebble", "kestrel-rs");
  assert.deepEqual(settlePinkSlip(race, true, ["quill-lite", "arc-s"]), [
    "quill-lite",
    "arc-s",
    "pebble",
    "kestrel-rs",
  ]);
});

test("a loss removes a stake restored by a newer garage save", () => {
  const race = beginPinkSlip(["quill-lite", "pebble"], "pebble", "kestrel-rs");
  assert.deepEqual(
    settlePinkSlip(race, false, ["quill-lite", "pebble", "arc-s"]),
    ["quill-lite", "arc-s"],
  );
});
