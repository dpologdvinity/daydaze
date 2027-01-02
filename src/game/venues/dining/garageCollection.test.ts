// Owned garage profiles persist independently of the car currently in use.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ROAD_CARS } from "../../driving/roster.ts";
import { parkedOrHome } from "../../city/traffic/drive.ts";
import { createDefaultSave, loadSave, serializeSave } from "../../save.ts";
import {
  cleanGarageProfiles,
  changeGarageCar,
  purchaseGarageCar,
  garageCollection,
  garageProfile,
} from "./garageCollection.ts";

const starter = parkedOrHome(null);
const custom = {
  ...starter,
  color: "#141018",
  rims: "gold",
  glow: "cyan",
  tint: "smoke",
  fuel: 0.25,
  damage: 0.4,
};

test("buy and switch restore each paint, mods, fuel and damage without another purchase", () => {
  const save = { ...createDefaultSave("Kai"), coins: 10_000, car: custom };
  const bought = purchaseGarageCar(save, "pebble");
  assert.equal(bought.coins, 9860);
  assert.equal(bought.car?.id, "pebble");
  assert.equal(bought.car?.fuel, 1);
  assert.equal(bought.car?.rims, undefined);
  assert.equal(bought.garageProfiles?.pebble?.source, "dealer");
  const edited = changeGarageCar(bought, {
    ...parkedOrHome(bought.car),
    color: "#3a6bff",
    rims: "black",
    fuel: 0.5,
  });
  const restored = changeGarageCar(edited, {
    ...parkedOrHome(edited.car),
    id: starter.id,
  });
  assert.equal(restored.car?.color, custom.color);
  assert.equal(restored.car?.rims, "gold");
  assert.equal(restored.car?.fuel, 0.25);
  assert.equal(restored.car?.damage, 0.4);
  const roundTrip = loadSave(serializeSave(restored), "Kai");
  const again = changeGarageCar(roundTrip, {
    ...parkedOrHome(roundTrip.car),
    id: "pebble",
  });
  assert.equal(again.car?.color, "#3a6bff");
  assert.equal(again.car?.rims, "black");
  assert.equal(again.car?.fuel, 0.5);
  assert.equal(again.car?.damage, 0);
  assert.equal(purchaseGarageCar(bought, "pebble"), bought);
  assert.equal(
    purchaseGarageCar({ ...save, coins: 0 }, "pebble").garage.length,
    1,
  );
  assert.equal(changeGarageCar(save, { ...starter, id: "pebble" }), save);
});

test("legacy damage and profile data are validated against the owned roster", () => {
  assert.deepEqual(cleanGarageProfiles(null, ["pebble"]), {});
  assert.deepEqual(
    cleanGarageProfiles(
      {
        pebble: {
          color: "#123456",
          fuel: 2,
          rims: "gold",
          glow: "wrong",
          source: "dealer",
        },
        "arc-s": { color: "#abcdef", fuel: 1 },
        "quill-lite": { color: "bad", source: "dealer" },
      },
      ["pebble", "quill-lite"],
    ),
    { pebble: { color: "#123456", fuel: 1, rims: "gold", source: "dealer" } },
  );
  const save = {
    ...createDefaultSave("Kai"),
    garage: [starter.id, "pebble"],
    garageDamage: { pebble: 0.7 },
  };
  const changed = changeGarageCar(save, { ...starter, id: "pebble" });
  assert.equal(changed.car?.damage, 0.7);
  assert.equal(garageProfile(changed, "pebble")?.source, "owned");
});

test("collection milestones award no repeatable cash and aspirational vehicles are sorted by price", () => {
  const save = createDefaultSave("Kai");
  const collection = garageCollection(save.garage, save.coins);
  assert.equal(collection.owned, 1);
  assert.equal(collection.next?.id, "pebble");
  assert.equal(collection.milestones[0]?.earned, false);
  const all = garageCollection([starter.id, "pebble", "arc-s"], 1e6);
  assert.equal(all.milestones[0]?.earned, true);
  assert.equal(all.next?.remaining, 0);
});

test("a complete collection has no next car and unowned profiles are inaccessible", () => {
  const full = garageCollection(
    ROAD_CARS.map((car) => car.id),
    0,
  );
  assert.equal(full.next, null);
  assert.ok(full.milestones.every((goal) => goal.earned));
  assert.equal(garageProfile(createDefaultSave("Kai"), "pebble"), null);
});
