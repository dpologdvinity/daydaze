// Garden bouquets use harvested stems, with no shop cost or partial consumption.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave, loadSave, serializeSave } from "./core/save.ts";
import { arrangeGardenBouquet, gardenBouquetNeeds } from "./gardenBouquets.ts";
import type { Bouquet } from "./venues/dining/florist.ts";

const draft: Bouquet = {
  stems: ["sunflower", "rose", "daisy", "basil"],
  wrap: "cream",
  ribbon: "green",
  vaseStyle: "ceramic",
};

test("a garden arrangement consumes each selected harvested stem and survives reload", () => {
  const save = createDefaultSave("Mango");
  save.garden.produce.sunflower = 2;
  save.garden.produce.rose = 2;
  save.garden.produce.daisy = 1;
  save.garden.produce.herb = 1;
  const next = arrangeGardenBouquet(save, draft);
  assert.ok(next);
  assert.equal(next.garden.produce.sunflower, 1);
  assert.equal(next.garden.produce.rose, 1);
  assert.equal(next.garden.produce.daisy, 0);
  assert.equal(next.garden.produce.herb, 0);
  assert.equal(next.coins, save.coins);
  assert.deepEqual(next.bouquet, draft);
  assert.deepEqual(loadSave(serializeSave(next), save.name).bouquet, draft);
  assert.equal(arrangeGardenBouquet(next, draft), null);
});

test("shop-only stems and incomplete drafts cannot consume garden inventory", () => {
  const save = createDefaultSave("Mango");
  assert.equal(
    gardenBouquetNeeds({ ...draft, stems: ["rose", "tulip", "basil"] }),
    null,
  );
  assert.equal(
    arrangeGardenBouquet(save, { ...draft, stems: ["sunflower"] }),
    null,
  );
  assert.equal(arrangeGardenBouquet(save, draft), null);
  assert.equal(save.garden.produce.sunflower, 0);
});

test("all ceramic vase detail files are shipped at the runtime paths", async () => {
  const { existsSync } = await import("node:fs");
  for (const tier of ["low", "medium", "high"])
    assert.ok(
      existsSync(`public/models/city-hobbies/baluster-vase-${tier}.glb`),
    );
});
