// Sunny Acres Farm: crop growth, watering, harvest yields, produce sales and animal feeding.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BLOCKERS,
  BOUNDS,
  cleanFarm,
  createDefaultFarm,
  CROPS,
  eatProduce,
  FARM_ANIMALS,
  FARM_SPECIES,
  FARMHAND_POS,
  fastForwardFarm,
  feedAnimal,
  harvestPlot,
  marketSell,
  plantSeed,
  plotGrowth,
  PRODUCE_FULL_PAY_BUNCHES,
  produceFullPayLeft,
  sellProduce,
  waterPlot,
  type CropId,
} from "./farm.ts";
import { dayOf } from "../../economy/challenges.ts";
import { must } from "../../core/typed.ts";

const DAY_MS = 86_400_000;
const DAY_1 = Date.UTC(2027, 0, 2, 12, 0, 0);
const DAY_2 = DAY_1 + DAY_MS;

test("crop catalog contains valid definitions for carrot, tomato, corn and wheat", () => {
  const ids: CropId[] = ["carrot", "tomato", "corn", "wheat"];
  for (const id of ids) {
    const crop = CROPS[id];
    assert.ok(crop, `missing crop: ${id}`);
    assert.ok(crop.name);
    assert.ok(crop.seedPrice > 0, `${id} seed price must be positive`);
    assert.ok(
      crop.sellPrice > crop.seedPrice,
      `${id} sell price must exceed seed price`,
    );
    assert.ok(
      crop.growthDurationMs > 0,
      `${id} growth duration must be positive`,
    );
    assert.ok(crop.yieldMin >= 1);
    assert.ok(crop.yieldMax >= crop.yieldMin);
  }
});

test("a default farm has six empty plots and an empty grocery basket", () => {
  const farm = createDefaultFarm();
  assert.equal(farm.plots.length, 6);
  for (const plot of farm.plots) {
    assert.equal(plot.crop, null);
    assert.equal(plot.plantedAt, 0);
    assert.equal(plot.wateredAt, null);
  }
  assert.deepEqual(farm.groceries, {
    carrot: 0,
    tomato: 0,
    corn: 0,
    wheat: 0,
  });
});

test("planting a seed sets the crop and timestamp", () => {
  const farm = createDefaultFarm();
  const now = 1000000;
  const res = plantSeed(farm, 0, "carrot", now);
  assert.ok(res);
  assert.equal(res.cost, CROPS.carrot.seedPrice);
  assert.equal(res.farm.plots[0].crop, "carrot");
  assert.equal(res.farm.plots[0].plantedAt, now);
  assert.equal(res.farm.plots[0].wateredAt, null);

  // planting on an already occupied plot is rejected
  assert.equal(plantSeed(res.farm, 0, "tomato", now), null);
  // invalid plot index is rejected
  assert.equal(plantSeed(res.farm, 99, "carrot", now), null);
  assert.equal(plantSeed(res.farm, -1, "carrot", now), null);
});

test("watering an unwatered planted plot starts its growth", () => {
  const farm = createDefaultFarm();
  const t0 = 1000000;
  const planted = must(plantSeed(farm, 1, "tomato", t0)).farm;

  // Cannot water an empty plot
  assert.equal(waterPlot(planted, 0, t0), null);

  const t1 = t0 + 5000;
  const watered = waterPlot(planted, 1, t1);
  assert.ok(watered);
  assert.equal(watered.plots[1].wateredAt, t1);

  // Watering already watered plot does not reset growth timer
  const t2 = t1 + 10000;
  const rewatered = waterPlot(watered, 1, t2);
  assert.equal(rewatered, null);
});

test("growth stages progress over time once watered", () => {
  const farm = createDefaultFarm();
  const t0 = 1000000;
  const planted = must(plantSeed(farm, 2, "corn", t0)).farm;
  const duration = CROPS.corn.growthDurationMs;

  // Unwatered: stage 0, progress 0, not ready
  const unwateredGrowth = plotGrowth(planted.plots[2], t0 + 50000);
  assert.equal(unwateredGrowth.stage, 0);
  assert.equal(unwateredGrowth.progress, 0);
  assert.equal(unwateredGrowth.ready, false);

  const watered = must(waterPlot(planted, 2, t0)).plots[2];

  // Stage 1: early sprout (progress < 0.33)
  const g1 = plotGrowth(watered, t0 + duration * 0.15);
  assert.equal(g1.stage, 1);
  assert.equal(g1.ready, false);

  // Stage 2: growing stem/leaves (0.33 <= progress < 0.66)
  const g2 = plotGrowth(watered, t0 + duration * 0.5);
  assert.equal(g2.stage, 2);
  assert.equal(g2.ready, false);

  // Stage 3: flowering/budding (0.66 <= progress < 1.0)
  const g3 = plotGrowth(watered, t0 + duration * 0.85);
  assert.equal(g3.stage, 3);
  assert.equal(g3.ready, false);

  // Stage 4: fully ripe and ready (progress >= 1.0)
  const g4 = plotGrowth(watered, t0 + duration);
  assert.equal(g4.stage, 4);
  assert.equal(g4.progress, 1);
  assert.equal(g4.ready, true);
});

test("harvesting yields produce and clears the plot", () => {
  const farm = createDefaultFarm();
  const t0 = 1000000;
  const planted = must(plantSeed(farm, 0, "wheat", t0)).farm;
  const watered = must(waterPlot(planted, 0, t0));
  const duration = CROPS.wheat.growthDurationMs;

  // Cannot harvest before ready
  assert.equal(harvestPlot(watered, 0, t0 + duration * 0.5), null);

  // Harvest when ready
  const harvested = harvestPlot(watered, 0, t0 + duration, () => 0.5);
  assert.ok(harvested);
  assert.equal(harvested.crop, "wheat");
  assert.ok(harvested.yieldCount >= CROPS.wheat.yieldMin);
  assert.ok(harvested.yieldCount <= CROPS.wheat.yieldMax);
  assert.equal(harvested.farm.plots[0].crop, null);
  assert.equal(harvested.farm.plots[0].plantedAt, 0);
  assert.equal(harvested.farm.plots[0].wateredAt, null);
  assert.equal(harvested.farm.groceries.wheat, harvested.yieldCount);
});

test("crop catalog uses cozy real-time growth timers", () => {
  assert.equal(CROPS.carrot.growthDurationMs, 1_200_000);
  assert.equal(CROPS.wheat.growthDurationMs, 1_800_000);
  assert.equal(CROPS.tomato.growthDurationMs, 2_400_000);
  assert.equal(CROPS.corn.growthDurationMs, 3_600_000);
});

test("marketSell pays 1.25x stand price floored", () => {
  assert.equal(marketSell("carrot"), 15);
  assert.equal(marketSell("wheat"), 18);
  assert.equal(marketSell("tomato"), 22);
  assert.equal(marketSell("corn"), 37);
});

test("plotGrowth clamps future wateredAt on clock rollback and never ripens early", () => {
  const farm = createDefaultFarm();
  const wateredAt = DAY_1 + 10 * 60_000;
  const planted = must(plantSeed(farm, 0, "carrot", wateredAt - 1000)).farm;
  const watered = must(waterPlot(planted, 0, wateredAt)).plots[0];

  // Clock rolled back 10 minutes behind wateredAt
  const rolledBack = plotGrowth(watered, DAY_1);
  assert.equal(rolledBack.stage, 1);
  assert.equal(rolledBack.progress, 0);
  assert.equal(rolledBack.ready, false);

  // Just before full duration after wateredAt: still not ready
  const almost = plotGrowth(
    watered,
    wateredAt + CROPS.carrot.growthDurationMs - 1,
  );
  assert.equal(almost.ready, false);

  // Full duration after wateredAt: ripe
  const ripe = plotGrowth(watered, wateredAt + CROPS.carrot.growthDurationMs);
  assert.equal(ripe.stage, 4);
  assert.equal(ripe.progress, 1);
  assert.equal(ripe.ready, true);
});

test("selling produce at the farm stand adds coins, updates ledger and rejects bad counts", () => {
  const farm = createDefaultFarm();
  farm.groceries.carrot = 5;

  // Cannot sell more than available, zero, negative, fractional, NaN, or invalid crop/now
  assert.equal(sellProduce(farm, "carrot", 6, "stand", DAY_1), null);
  assert.equal(sellProduce(farm, "carrot", 0, "stand", DAY_1), null);
  assert.equal(sellProduce(farm, "carrot", -2, "stand", DAY_1), null);
  assert.equal(sellProduce(farm, "carrot", 1.5, "stand", DAY_1), null);
  assert.equal(sellProduce(farm, "carrot", Number.NaN, "stand", DAY_1), null);
  assert.equal(sellProduce(farm, "tomato", 1, "stand", DAY_1), null);
  assert.equal(
    Reflect.apply(sellProduce, undefined, [farm, "dragon", 1, "stand", DAY_1]),
    null,
  );
  assert.equal(sellProduce(farm, "carrot", 1, "stand", Number.NaN), null);

  const sold = sellProduce(farm, "carrot", 3, "stand", DAY_1);
  assert.ok(sold);
  assert.equal(sold.coinsEarned, 3 * CROPS.carrot.sellPrice);
  assert.equal(sold.farm.groceries.carrot, 2);
  assert.deepEqual(sold.farm.produce, { day: dayOf(DAY_1), sold: 3 });
  // Input farm is untouched
  assert.equal(farm.groceries.carrot, 5);
  assert.deepEqual(farm.produce, { day: 0, sold: 0 });
});

test("sellProduce applies shared 12-bunch daily allowance across stand and market, boundary crossing, and UTC rollover", () => {
  assert.equal(PRODUCE_FULL_PAY_BUNCHES, 12);

  const farm = createDefaultFarm();
  farm.groceries.wheat = 20;
  farm.groceries.corn = 10;

  assert.equal(produceFullPayLeft(farm, DAY_1), 12);

  // Sell 10 wheat at market: all 10 full market price (18c)
  const first = must(sellProduce(farm, "wheat", 10, "market", DAY_1));
  assert.equal(first.coinsEarned, 10 * 18);
  assert.equal(first.farm.produce.sold, 10);
  assert.equal(produceFullPayLeft(first.farm, DAY_1), 2);

  // Cross boundary at stand: sell 4 wheat -> 2 full stand (15c) + 2 half stand (floor(15/2)=7c)
  const cross = must(sellProduce(first.farm, "wheat", 4, "stand", DAY_1));
  assert.equal(cross.coinsEarned, 2 * 15 + 2 * 7);
  assert.equal(cross.farm.produce.sold, 14);
  assert.equal(produceFullPayLeft(cross.farm, DAY_1), 0);

  // Past allowance at market: pays half stand price (floor(30/2)=15c), NOT half market price
  const afterCap = must(sellProduce(cross.farm, "corn", 3, "market", DAY_1));
  assert.equal(afterCap.coinsEarned, 3 * 15);
  assert.equal(afterCap.farm.produce.sold, 17);
  assert.equal(produceFullPayLeft(afterCap.farm, DAY_1), 0);

  // Next UTC day resets allowance to 12 full-price bunches
  assert.equal(produceFullPayLeft(afterCap.farm, DAY_2), 12);
  const nextDay = must(sellProduce(afterCap.farm, "corn", 2, "market", DAY_2));
  assert.equal(nextDay.coinsEarned, 2 * 37);
  assert.deepEqual(nextDay.farm.produce, { day: dayOf(DAY_2), sold: 2 });
  assert.equal(produceFullPayLeft(nextDay.farm, DAY_2), 10);
});

test("sellProduce handles market boundary crossing cleanly", () => {
  const farm = createDefaultFarm();
  farm.groceries.tomato = 6;
  farm.produce = { day: dayOf(DAY_1), sold: 10 };

  // 2 full at market (22c) + 2 half stand (9c)
  const res = must(sellProduce(farm, "tomato", 4, "market", DAY_1));
  assert.equal(res.coinsEarned, 2 * 22 + 2 * 9);
  assert.equal(res.farm.produce.sold, 14);
});

test("eatProduce consumes one bunch from groceries or returns null when empty", () => {
  const farm = createDefaultFarm();
  assert.equal(eatProduce(farm, "carrot"), null);
  assert.equal(Reflect.apply(eatProduce, undefined, [farm, "dragon"]), null);

  farm.groceries.carrot = 2;
  const afterOne = must(eatProduce(farm, "carrot"));
  assert.equal(afterOne.groceries.carrot, 1);
  assert.equal(farm.groceries.carrot, 2);

  const afterTwo = must(eatProduce(afterOne, "carrot"));
  assert.equal(afterTwo.groceries.carrot, 0);
  assert.equal(eatProduce(afterTwo, "carrot"), null);
});

test("fast-forward accelerates plot timers for testing", () => {
  const farm = createDefaultFarm();
  const t0 = 1000000;
  const planted = must(plantSeed(farm, 0, "carrot", t0)).farm;
  const watered = must(waterPlot(planted, 0, t0));

  const duration = CROPS.carrot.growthDurationMs;
  const shifted = fastForwardFarm(watered, duration);
  const growth = plotGrowth(shifted.plots[0], t0);
  assert.equal(growth.ready, true);
  assert.equal(growth.stage, 4);
});

test("feeding farm animals records timestamp and triggers heart", () => {
  const farm = createDefaultFarm();
  const t0 = 1000000;
  const fed = feedAnimal(farm, "cow", t0);
  assert.ok(fed.heart);
  assert.equal(fed.farm.animalsFedAt.cow, t0);
});

test("cleanFarm validates and sanitizes corrupt or legacy stored data", () => {
  const fallback = createDefaultFarm();
  assert.deepEqual(cleanFarm(null), fallback);
  assert.deepEqual(cleanFarm("garbage"), fallback);
  assert.deepEqual(cleanFarm({}), fallback);

  const partial = {
    plots: [
      { crop: "carrot", plantedAt: 12345, wateredAt: 23456 },
      { crop: "unknown-fruit", plantedAt: 100, wateredAt: 200 },
      "corrupt",
    ],
    groceries: { carrot: 3, tomato: -5, invalid: 99 },
    animalsFedAt: { cow: 5555 },
  };

  const cleaned = cleanFarm(partial);
  assert.equal(cleaned.plots.length, 6);
  assert.equal(cleaned.plots[0].crop, "carrot");
  assert.equal(cleaned.plots[0].plantedAt, 12345);
  assert.equal(cleaned.plots[0].wateredAt, 23456);
  assert.equal(cleaned.plots[1].crop, null); // invalid crop was cleaned to null
  assert.equal(cleaned.plots[2].crop, null);
  assert.equal(cleaned.groceries.carrot, 3);
  assert.equal(cleaned.groceries.tomato, 0); // negative clamped to 0
  assert.equal(cleaned.animalsFedAt.cow, 5555);
});

test("every farm animal's pen is open ground, and each kind can be fed", () => {
  for (const a of FARM_ANIMALS) {
    assert.ok(a.pen.x1 > a.pen.x0 && a.pen.z1 > a.pen.z0);
    assert.ok(FARM_SPECIES.includes(a.kind));
  }
  assert.equal(new Set(FARM_SPECIES).size, FARM_SPECIES.length);
  for (const kind of ["cow", "pig", "sheep", "chicken"] as const)
    assert.ok(FARM_SPECIES.includes(kind));
});

test("cleanFarm salvages a damaged save without throwing", () => {
  const bad = cleanFarm({
    plots: [
      null,
      5,
      { crop: "dragon", plantedAt: -1 },
      { crop: "corn", plantedAt: 9, wateredAt: 12 },
    ],
    groceries: { carrot: -3, corn: 2.9, wheat: "lots" },
    animalsFedAt: { cow: 5, pig: "never" },
  });
  assert.equal(bad.plots.length, 6);
  assert.equal(bad.plots[2]?.crop, null);
  assert.deepEqual(bad.plots[3], { crop: "corn", plantedAt: 9, wateredAt: 12 });
  assert.equal(bad.groceries.carrot, 0);
  assert.equal(bad.groceries.corn, 2);
  assert.equal(bad.groceries.wheat, 0);
  assert.deepEqual(bad.animalsFedAt, { cow: 5 });
  assert.deepEqual(bad.produce, { day: 0, sold: 0 });
  assert.deepEqual(cleanFarm("nope"), createDefaultFarm());
});

test("cleanFarm validates produce ledger and preserves finite future timestamps without clamping", () => {
  const future = Date.now() + 60_000;
  const cleaned = cleanFarm({
    plots: [{ crop: "carrot", plantedAt: future, wateredAt: future }],
    groceries: {},
    animalsFedAt: {},
    produce: { day: 20_100, sold: 7 },
  });
  assert.equal(cleaned.plots[0]?.plantedAt, future);
  assert.equal(cleaned.plots[0]?.wateredAt, future);
  assert.deepEqual(cleaned.produce, { day: 20_100, sold: 7 });

  const invalid = cleanFarm({
    plots: [],
    produce: { day: -1, sold: 2.5 },
  });
  assert.deepEqual(invalid.produce, { day: 0, sold: 0 });
});

test("FARMHAND_POS is inside bounds and clear of every blocker", () => {
  const [x, z] = FARMHAND_POS;
  assert.ok(x > BOUNDS.x0 && x < BOUNDS.x1, "x inside bounds");
  assert.ok(z > BOUNDS.z0 && z < BOUNDS.z1, "z inside bounds");
  for (const poly of BLOCKERS) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i];
      const [xj, zj] = poly[j];
      const intersect =
        zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi;
      if (intersect) inside = !inside;
    }
    assert.equal(inside, false, "farmhand must not overlap a blocker");
  }
});
