// Harvest receipts: each planting pays its harvest and clears its plot once,
// however many tabs or devices carry it.
import assert from "node:assert/strict";
import test from "node:test";
import {
  createDefaultFarm,
  harvestPlot,
  plantSeed,
  waterPlot,
} from "../venues/outdoors/farm.ts";
import {
  createDefaultGarden,
  harvestPlot as gardenHarvest,
  plantSeed as gardenPlant,
  waterPlot as gardenWater,
} from "../venues/outdoors/garden.ts";
import { MAX_RECEIPTS, addReceipt, cleanReceipts } from "./harvestLedger.ts";
import { mergeCropRecords } from "../progression/hobbyMilestones.ts";
import { must } from "../core/typed.ts";

const T0 = 1_000_000;
const DAY = 24 * 60 * 60 * 1000;

function ripeFarm(plots: number[]) {
  let farm = createDefaultFarm();
  for (const plot of plots) {
    farm = must(plantSeed(farm, plot, "carrot", T0)).farm;
    farm = must(waterPlot(farm, plot, T0));
  }
  return farm;
}

const records = (
  farm = createDefaultFarm(),
  garden = createDefaultGarden(),
) => ({ farm, garden });

test("harvests on different plots in two tabs both reach the pantry", () => {
  const shared = ripeFarm([0, 1]);
  const a = must(harvestPlot(shared, 0, T0 + DAY, () => 0)).farm;
  const b = must(harvestPlot(shared, 1, T0 + DAY, () => 0.99)).farm;
  const merged = mergeCropRecords(records(a), records(b));
  assert.equal(merged.farm.groceries.carrot, 2 + 4);
  assert.equal(merged.farm.plots[0].crop, null);
  assert.equal(merged.farm.plots[1].crop, null);
  assert.equal(merged.farm.harvests.length, 2);
});

test("merging the same harvest again changes nothing", () => {
  const shared = ripeFarm([0]);
  const a = must(harvestPlot(shared, 0, T0 + DAY, () => 0)).farm;
  const once = mergeCropRecords(records(shared), records(a));
  assert.equal(once.farm.groceries.carrot, 2);
  assert.equal(mergeCropRecords(once, records(a)), once);
});

test("a stale tab cannot re-plant or resurrect a harvested plot", () => {
  const shared = ripeFarm([0]);
  const harvested = must(harvestPlot(shared, 0, T0 + DAY, () => 0)).farm;
  const merged = mergeCropRecords(records(harvested), records(shared));
  assert.equal(merged.farm.plots[0].crop, null);
  assert.equal(merged.farm.groceries.carrot, 2);
});

test("a harvest retried by two tabs converges on the larger yield", () => {
  const shared = ripeFarm([0]);
  const low = must(harvestPlot(shared, 0, T0 + DAY, () => 0)).farm;
  const high = must(harvestPlot(shared, 0, T0 + DAY, () => 0.99)).farm;
  const ab = mergeCropRecords(records(low), records(high));
  const ba = mergeCropRecords(records(high), records(low));
  assert.equal(ab.farm.groceries.carrot, 4);
  assert.equal(ba.farm.groceries.carrot, 4);
  assert.deepEqual(ab.farm.harvests, ba.farm.harvests);
});

test("a planting the other tab never saw fills an empty plot, and watering carries over", () => {
  const empty = createDefaultFarm();
  const planted = must(plantSeed(empty, 2, "corn", T0)).farm;
  const merged = mergeCropRecords(records(empty), records(planted));
  assert.equal(merged.farm.plots[2].crop, "corn");
  const watered = must(waterPlot(planted, 2, T0 + 5));
  const both = mergeCropRecords(merged, records(watered));
  assert.equal(both.farm.plots[2].wateredAt, T0 + 5);
});

test("an older planting does not overwrite a newer settled one", () => {
  const first = must(plantSeed(createDefaultFarm(), 0, "carrot", T0)).farm;
  const done = must(
    harvestPlot(must(waterPlot(first, 0, T0)), 0, T0 + DAY, () => 0),
  ).farm;
  const merged = mergeCropRecords(records(done), records(first));
  assert.equal(merged.farm.plots[0].crop, null);
});

test("garden harvests reconcile the same way", () => {
  let shared = createDefaultGarden();
  shared = must(gardenPlant(shared, 0, "herb", T0)).garden;
  shared = must(gardenWater(shared, 0, T0));
  const mine = must(gardenHarvest(shared, 0, T0 + 3 * DAY, () => 0)).garden;
  const merged = mergeCropRecords(
    records(createDefaultFarm(), shared),
    records(createDefaultFarm(), mine),
  );
  assert.ok(merged.garden.produce.herb > 0);
  assert.equal(merged.garden.plots[0].crop, null);
  assert.equal(merged.garden.plots[0].claimed, true);
});

test("old receipts are dropped but each plot keeps its latest, so a replay stays settled", () => {
  let farm = createDefaultFarm();
  for (let i = 1; i <= MAX_RECEIPTS + 3; i++)
    farm = {
      ...farm,
      harvests: addReceipt(farm.harvests, {
        plot: i % 6,
        plantedAt: i * 10,
        crop: "wheat",
        yield: 1,
      }),
    };
  assert.equal(farm.harvests.length, MAX_RECEIPTS);
  const old = {
    ...createDefaultFarm(),
    groceries: { ...createDefaultFarm().groceries, wheat: 9 },
    harvests: [{ plot: 0, plantedAt: 5, crop: "wheat" as const, yield: 9 }],
  };
  assert.equal(
    mergeCropRecords(records(farm), records(old)).farm.groceries.wheat,
    0,
  );
});

test("a still-growing older planting is not cleared by newer receipts elsewhere", () => {
  let farm = ripeFarm([0]);
  for (let i = 1; i <= MAX_RECEIPTS + 3; i++)
    farm = {
      ...farm,
      harvests: addReceipt(farm.harvests, {
        plot: 1 + (i % 5),
        plantedAt: T0 + i * 10,
        crop: "wheat",
        yield: 1,
      }),
    };
  const merged = mergeCropRecords(records(farm), records(farm));
  assert.equal(merged.farm.plots[0].crop, "carrot");
});

test("produce the other side already sold is not credited back", () => {
  const shared = ripeFarm([0]);
  const sold = {
    ...must(harvestPlot(shared, 0, T0 + DAY, () => 0.99)).farm,
    groceries: { ...shared.groceries, carrot: 1 },
  };
  const merged = mergeCropRecords(records(shared), records(sold));
  assert.equal(merged.farm.groceries.carrot, 1);
  assert.equal(merged.farm.plots[0].crop, null);
});

test("cleanReceipts drops malformed entries and caps yields", () => {
  const ids = ["carrot", "corn"] as const;
  assert.deepEqual(cleanReceipts("nope", ids, 6), []);
  const good = { plot: 1, plantedAt: 5, crop: "corn", yield: 99999 };
  const cleaned = cleanReceipts(
    [
      good,
      { ...good, yield: 2 },
      { ...good, plot: 9 },
      { ...good, plot: 1.5 },
      { ...good, plantedAt: 0 },
      { ...good, crop: "kale" },
      { ...good, yield: -1 },
      null,
    ],
    ids,
    6,
  );
  assert.deepEqual(cleaned, [
    { plot: 1, plantedAt: 5, crop: "corn", yield: 1000 },
  ]);
});
