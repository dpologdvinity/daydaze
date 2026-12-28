// Fishing journal: discoveries, personal records, and fair information about
// the rare fish players can find in each of the five waters.
import test from "node:test";
import assert from "node:assert/strict";
import {
  FISHING_SPOTS,
  castDistance,
  strike,
  type Catch,
} from "../minigames/fishing.ts";
import { fishProgress, fullCastOdds, recordFish } from "./fishJournal.ts";
import { typedKeys } from "../core/typed.ts";

test("a landing discovers a species and subsequent catches improve only its best", () => {
  const catchFish: Catch = { species: "Sea bass", kg: 2, outcome: "landed" };
  const first = recordFish({}, "boardwalk", catchFish);
  assert.deepEqual(first, { boardwalk: { "Sea bass": 2 } });
  assert.equal(recordFish(first, "boardwalk", catchFish), first);
  assert.equal(recordFish(first, "boardwalk", { ...catchFish, kg: 1 }), first);
  const improved = recordFish(first, "boardwalk", { ...catchFish, kg: 3 });
  assert.deepEqual(improved, { boardwalk: { "Sea bass": 3 } });
  assert.deepEqual(first, { boardwalk: { "Sea bass": 2 } });
  assert.deepEqual(fishProgress(improved, "boardwalk"), {
    caught: 1,
    total: FISHING_SPOTS.boardwalk.species.length,
  });
  assert.equal(fishProgress(improved, "marina").caught, 0);
});

test("lost fish and out-of-water species do not advance the journal", () => {
  const empty = {};
  assert.equal(
    recordFish(empty, "farm", {
      species: "Golden koi",
      kg: 0,
      outcome: "lost",
    }),
    empty,
  );
  assert.equal(
    recordFish(empty, "farm", {
      species: "Golden koi",
      kg: 0,
      outcome: "early",
    }),
    empty,
  );
  assert.equal(
    recordFish(empty, "farm", {
      species: "Sardine",
      kg: 0.2,
      outcome: "landed",
    }),
    empty,
  );
  assert.equal(
    recordFish(empty, "farm", {
      species: "Golden koi",
      kg: Infinity,
      outcome: "landed",
    }),
    empty,
  );
});

test("every fishing spot has a rare catch and full-power bite odds total one", () => {
  for (const spot of typedKeys(FISHING_SPOTS)) {
    const species = FISHING_SPOTS[spot].species;
    const odds = species.map((fish) => fullCastOdds(spot, fish));
    assert.ok(
      odds.some((p) => p > 0 && p < 0.08),
      spot,
    );
    assert.ok(
      odds.every((p) => p > 0),
      spot,
    );
    assert.ok(Math.abs(odds.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  }
});

test("the smallest landed minnows are rounded to a tenth and recorded", () => {
  const spot = FISHING_SPOTS.farm;
  const caught = Array.from({ length: 100 }, (_, seed) =>
    strike(seed, 2.5, 0.6, spot.species),
  ).find((fish) => fish.species === "Minnow" && fish.kg === 0.1);
  assert.ok(caught);
  assert.deepEqual(recordFish({}, "farm", caught), { farm: { Minnow: 0.1 } });
});

test("full power from the open-water boat can hook a swordfish", () => {
  const spot = FISHING_SPOTS["open-water"];
  const distance = castDistance(1, spot.castRange);
  assert.equal(distance, 30);
  const caught = Array.from({ length: 500 }, (_, seed) =>
    strike(seed, distance, 0.1, spot.species),
  ).find((fish) => fish.species === "Swordfish");
  assert.ok(caught && caught.outcome === "landed");
});

test("a fish out of cast reach has zero full-cast bite odds", () => {
  const fish = FISHING_SPOTS.farm.species[0];
  assert.ok(fish);
  assert.equal(fullCastOdds("farm", { ...fish, reach: 1000 }), 0);
});
