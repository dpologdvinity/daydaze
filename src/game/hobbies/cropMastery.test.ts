// Crop mastery advances only for real harvests and keeps rare varieties.
import assert from "node:assert/strict";
import test from "node:test";
import {
  createDefaultFarm,
  harvestPlot as harvestFarm,
  plantSeed as plantFarm,
  waterPlot as waterFarm,
  CROPS,
  cleanFarm,
} from "../venues/outdoors/farm.ts";
import {
  createDefaultGarden,
  harvestPlot as harvestGarden,
  plantSeed as plantGarden,
  waterPlot as waterGarden,
  GARDEN_CROPS,
  cleanGarden,
} from "../venues/outdoors/garden.ts";
import { must } from "../core/typed.ts";
import {
  cleanCropMastery,
  mergeCropMastery,
  recordHarvest,
} from "./cropMastery.ts";

test("a farm harvest updates mastery once, while an unripe or empty plot does not", () => {
  const start = 1_000_000;
  const planted = must(plantFarm(createDefaultFarm(), 0, "carrot", start)).farm;
  const watered = must(waterFarm(planted, 0, start));
  assert.equal(
    harvestFarm(watered, 0, start, () => 0),
    null,
  );
  const harvested = must(
    harvestFarm(watered, 0, start + CROPS.carrot.growthDurationMs, () => 0),
  );
  assert.equal(harvested.farm.mastery.carrot?.harvests, 1);
  assert.equal(
    harvestFarm(
      harvested.farm,
      0,
      start + CROPS.carrot.growthDurationMs,
      () => 0,
    ),
    null,
  );
  assert.equal(watered.mastery.carrot, undefined);
});

test("the community garden records harvests independently of farm records", () => {
  const start = 1_000_000;
  const planted = must(
    plantGarden(createDefaultGarden(), 0, "tomato", start),
  ).garden;
  const watered = must(waterGarden(planted, 0, start));
  const harvested = must(
    harvestGarden(
      watered,
      0,
      start + GARDEN_CROPS.tomato.growthDurationMs,
      () => 0,
    ),
  );
  assert.equal(harvested.garden.mastery.tomato?.harvests, 1);
  assert.equal(createDefaultFarm().mastery.tomato, undefined);
});

test("cleaned mastery retains only valid crop ids and bounded counts", () => {
  assert.deepEqual(
    cleanFarm({
      mastery: {
        carrot: { harvests: 8, rare: 2 },
        tomato: { harvests: 4, rare: 10 },
        wheat: { harvests: -1, rare: 0 },
        strawberry: { harvests: 5, rare: 5 },
      },
    }).mastery,
    {
      carrot: { harvests: 8, rare: 2 },
      tomato: { harvests: 4, rare: 4 },
    },
  );
  assert.deepEqual(
    cleanGarden({
      mastery: {
        sunflower: { harvests: 1, rare: 1 },
        herb: { harvests: "1", rare: 1 },
      },
    }).mastery,
    { sunflower: { harvests: 1, rare: 1 } },
  );
  assert.deepEqual(cleanFarm({}).mastery, {});
  assert.deepEqual(cleanGarden({}).mastery, {});
});

test("rare varieties are fixed by planting rather than the yield roll or harvest time", () => {
  const outcomes = new Set<boolean>();
  for (let i = 0; i < 80; i++) {
    const start = 1_000_000 + i * 97;
    const planted = must(
      plantFarm(createDefaultFarm(), 0, "carrot", start),
    ).farm;
    const watered = must(waterFarm(planted, 0, start));
    const now = start + CROPS.carrot.growthDurationMs;
    const first = must(harvestFarm(watered, 0, now, () => 0));
    const second = must(harvestFarm(watered, 0, now + 1000, () => 0.9));
    assert.equal(first.rare, second.rare);
    assert.equal(first.farm.mastery.carrot?.rare, first.rare ? 1 : 0);
    outcomes.add(first.rare);
  }
  assert.equal(outcomes.size, 2);
});

test("concurrent harvests of the same crop on distinct plots both count and retries do not", () => {
  const start = 1_000_000;
  let farm = createDefaultFarm();
  for (const index of [0, 1]) {
    farm = must(plantFarm(farm, index, "carrot", start)).farm;
    farm = must(waterFarm(farm, index, start));
  }
  const now = start + CROPS.carrot.growthDurationMs;
  const a = must(harvestFarm(farm, 0, now, () => 0)).farm;
  const b = must(harvestFarm(farm, 1, now, () => 0)).farm;
  const aClean = cleanFarm(a);
  const bClean = cleanFarm(b);
  const merged = mergeCropMastery(aClean.mastery, bClean.mastery, ["carrot"]);
  assert.equal(merged.carrot?.harvests, 2);
  assert.equal(mergeCropMastery(merged, bClean.mastery, ["carrot"]), merged);
  assert.equal(
    mergeCropMastery(aClean.mastery, aClean.mastery, ["carrot"]),
    aClean.mastery,
  );
});

test("merging a newly discovered crop retains both existing and incoming records", () => {
  const local = cleanFarm({
    mastery: { wheat: { harvests: 3, rare: 1 } },
  }).mastery;
  const remote = cleanFarm({
    mastery: {
      carrot: { harvests: 1, rare: 1, plots: { 0: { harvests: 1, rare: 1 } } },
    },
  }).mastery;
  const ids = ["carrot", "wheat"] as const;
  const merged = mergeCropMastery(local, remote, ids);
  assert.deepEqual(merged, { ...local, ...remote });
  assert.equal(local.carrot, undefined);
  assert.equal(mergeCropMastery(merged, remote, ids), merged);
  assert.equal(mergeCropMastery(merged, local, ids), merged);
});

test("legacy records without plots or a rare count still clean, count and merge", () => {
  const ids = ["carrot"] as const;
  assert.deepEqual(
    cleanCropMastery({ carrot: { harvests: 2, rare: "x" } }, ids),
    { carrot: { harvests: 2, rare: 0 } },
  );
  assert.deepEqual(cleanCropMastery("nope", ids), {});
  const legacy = { carrot: { harvests: 2, rare: 0 } };
  assert.deepEqual(recordHarvest(legacy, "carrot", false, 3).carrot, {
    harvests: 3,
    rare: 0,
    plots: { 3: { harvests: 1, rare: 0 } },
  });
  const twice = recordHarvest(
    recordHarvest({}, "carrot", true, 1),
    "carrot",
    false,
    1,
  );
  assert.deepEqual(twice.carrot?.plots, { 1: { harvests: 2, rare: 1 } });
  const capped = { carrot: { harvests: 100_000, rare: 0 } };
  assert.equal(recordHarvest(capped, "carrot", true, 0), capped);
  // neither side has plot data: the larger legacy total simply wins
  assert.deepEqual(
    mergeCropMastery(legacy, { carrot: { harvests: 5, rare: 1 } }, ids),
    { carrot: { harvests: 5, rare: 1 } },
  );
});
