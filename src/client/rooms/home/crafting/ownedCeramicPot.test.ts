// Tests for `ownedCeramicPot`: the Clay Day shelf shows the first owned pot.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FiredPot } from "../../../../game/minigames/pottery.ts";
import { ownedCeramicPot } from "./ownedCeramicPot.ts";

/** A record shaped like a journal entry; only `owned` and `pot` matter here. */
const rec = (owned: number, pot: FiredPot) => ({
  crafted: owned,
  owned,
  best: 0,
  pot,
});
const potA: FiredPot = {
  clay: { left: [], right: [], height: 1 },
  target: "vase",
  glaze: "a",
  score: 1,
};
const potB: FiredPot = { ...potA, glaze: "b" };

describe("ownedCeramicPot", () => {
  it("falls through an unowned collector record to an owned planter", () => {
    const pot = ownedCeramicPot({
      "collector-ceramic": rec(0, potA),
      "clay-planter": rec(1, potB),
    });
    assert.equal(pot, potB);
  });
  it("prefers the owned collector pot and handles no records", () => {
    assert.equal(
      ownedCeramicPot({
        "collector-ceramic": rec(2, potA),
        "clay-planter": rec(1, potB),
      }),
      potA,
    );
    assert.equal(ownedCeramicPot(undefined), undefined);
  });
});
