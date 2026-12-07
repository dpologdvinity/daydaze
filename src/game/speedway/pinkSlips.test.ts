// Pink-slip stakes remove the wager up front and pay the opponent only on a win.
import { test } from "node:test";
import assert from "node:assert/strict";
import { beginPinkSlip, settlePinkSlip } from "./pinkSlips.ts";

test("a valid stake leaves the garage immediately and winning adds the prize", () => {
  const race = beginPinkSlip(["quill-lite", "pebble"], "pebble", "kestrel-rs");
  assert.deepEqual(race, { garage: ["quill-lite"], prize: "kestrel-rs" });
  assert.deepEqual(settlePinkSlip(race, true), ["quill-lite", "kestrel-rs"]);
  assert.deepEqual(settlePinkSlip(race, false), ["quill-lite"]);
});

test("rejects starter, unowned, invalid and already owned stakes or prizes", () => {
  const garage = ["quill-lite", "pebble"];
  assert.equal(beginPinkSlip(garage, "quill-lite", "kestrel-rs"), null);
  assert.equal(beginPinkSlip(garage, "kestrel-rs", "pebble"), null);
  assert.equal(beginPinkSlip(garage, "pebble", "zip-kart"), null);
  assert.equal(beginPinkSlip(garage, "pebble", "quill-lite"), null);
});
