// Private grow station rules, including atomically transferring a harvest.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import type { Inventory } from "../economy/inventory.ts";
import {
  cleanGrow,
  emptyGrow,
  growAction,
  growStatus,
  GROW_SEED_PRICE,
  GROW_WAIT_MS,
  GROW_WILT_MS,
  type GrowWallet,
} from "./grow.ts";

const start = 1_000_000;
const fresh = (): GrowWallet => ({
  grow: emptyGrow(),
  coins: 20,
  inventory: {},
});
const plant = (state = fresh()) => {
  const next = growAction(
    "adult",
    state,
    { kind: "plant", plot: 0, strain: "hybrid" },
    start,
  );
  assert.ok(next);
  return next;
};
const water = (state = plant(), now = start) => {
  const next = growAction("adult", state, { kind: "water", plot: 0 }, now);
  assert.ok(next);
  return next;
};

test("home grow buys a seed once, in either of two pots", () => {
  const state = fresh();
  const next = plant(state);
  assert.equal(next.coins, 20 - GROW_SEED_PRICE);
  assert.equal(next.grow[0]?.strain, "hybrid");
  assert.equal(state.grow[0], null);
  assert.equal(
    growAction(
      "adult",
      next,
      { kind: "plant", plot: 0, strain: "sativa" },
      start,
    ),
    null,
  );
  assert.ok(
    growAction(
      "adult",
      next,
      { kind: "plant", plot: 1, strain: "sativa" },
      start,
    ),
  );
  assert.equal(
    growAction(
      "adult",
      state,
      { kind: "plant", plot: 2, strain: "hybrid" },
      start,
    ),
    null,
  );
  assert.equal(
    growAction(
      "adult",
      { ...state, coins: 0 },
      { kind: "plant", plot: 0, strain: "hybrid" },
      start,
    ),
    null,
  );
});

test("home grow waits for water and time, then yields the selected pouch item once", () => {
  const planted = plant();
  assert.equal(growStatus(planted.grow[0] ?? null, start).stage, "unwatered");
  assert.equal(
    growAction(
      "adult",
      planted,
      { kind: "harvest", plot: 0 },
      start + GROW_WAIT_MS,
    ),
    null,
  );
  const watered = water(planted);
  const earlier = start + GROW_WAIT_MS - 1;
  assert.deepEqual(growStatus(watered.grow[0] ?? null, earlier), {
    stage: "growing",
    remainingMs: 1,
  });
  assert.equal(
    growAction("adult", watered, { kind: "harvest", plot: 0 }, earlier),
    null,
  );
  const ready = start + GROW_WAIT_MS;
  const result = growAction(
    "adult",
    watered,
    { kind: "harvest", plot: 0 },
    ready,
  );
  assert.ok(result);
  assert.deepEqual(result.inventory, { "joint-hybrid": 2 });
  assert.equal(result.coins, watered.coins);
  assert.equal(result.grow[0], null);
  assert.equal(
    growAction("adult", result, { kind: "harvest", plot: 0 }, ready),
    null,
  );
});

test("home grow applies a queued action to the updated wallet and pouch", () => {
  const original = fresh();
  const optimistic = plant(original);
  const current = { ...original, coins: 11, inventory: { "joint-indica": 1 } };
  const committed = plant(current);
  assert.equal(committed.coins, 11 - GROW_SEED_PRICE);
  assert.notEqual(committed.coins, optimistic.coins);
  assert.deepEqual(committed.inventory, current.inventory);
  const drained = { ...original, coins: GROW_SEED_PRICE - 1 };
  assert.equal(
    growAction(
      "adult",
      drained,
      { kind: "plant", plot: 0, strain: "hybrid" },
      start,
    ),
    null,
  );
});

test("home grow recovers from wilting without resetting earned growth", () => {
  const watered = water();
  const late = start + GROW_WILT_MS;
  assert.deepEqual(growStatus(watered.grow[0] ?? null, late), {
    stage: "wilted",
    remainingMs: 0,
  });
  assert.equal(growStatus(plant().grow[0] ?? null, late).stage, "wilted");
  assert.equal(
    growAction("adult", watered, { kind: "harvest", plot: 0 }, late),
    null,
  );
  assert.equal(
    growStatus(water(watered, late).grow[0] ?? null, late).stage,
    "ready",
  );
  assert.equal(
    growStatus(water(plant(), late).grow[0] ?? null, late).stage,
    "growing",
  );
  assert.equal(
    growAction("adult", watered, { kind: "water", plot: 0 }, start - 1),
    null,
  );
});

test("home grow retries a full-pouch harvest without losing the plant", () => {
  const state = water();
  const now = start + GROW_WAIT_MS;
  const fullPouches: Inventory[] = [
    { "joint-hybrid": 9 },
    { "joint-hemp": 10, "joint-indica": 10, "joint-sativa": 9 },
  ];
  for (const inventory of fullPouches) {
    assert.equal(
      growAction(
        "adult",
        { ...state, inventory },
        { kind: "harvest", plot: 0 },
        now,
      ),
      null,
    );
  }
  assert.ok(
    growAction(
      "adult",
      { ...state, inventory: { "joint-hybrid": 8 } },
      { kind: "harvest", plot: 0 },
      now,
    ),
  );
});

test("home grow actions are blocked for the teen tier", () => {
  const state = water();
  assert.equal(
    growAction(
      "teen",
      state,
      { kind: "plant", plot: 1, strain: "hemp" },
      start,
    ),
    null,
  );
  assert.equal(
    growAction("teen", state, { kind: "water", plot: 0 }, start),
    null,
  );
  assert.equal(
    growAction(
      "teen",
      state,
      { kind: "harvest", plot: 0 },
      start + GROW_WAIT_MS,
    ),
    null,
  );
});

test("home grow cleans old or invalid saves and round-trips valid plots", () => {
  assert.deepEqual(cleanGrow(undefined), [null, null]);
  assert.deepEqual(cleanGrow([{}, { strain: "fake", plantedAt: start }]), [
    null,
    null,
  ]);
  assert.deepEqual(
    cleanGrow([
      { strain: "hybrid", plantedAt: Infinity },
      {
        strain: "hybrid",
        plantedAt: start,
        firstWaterAt: start + 1,
        wateredAt: start,
      },
    ]),
    [null, null],
  );
  const state = water();
  assert.deepEqual(cleanGrow([...state.grow, state.grow[0]]), state.grow);
});

test("home grow ships the young, mature and high-detail plant models", () => {
  for (const name of [
    "cannabis-young",
    "cannabis-mature",
    "cannabis-mature-hq",
  ])
    assert.ok(existsSync(`public/models/home-grow/${name}.glb`), name);
});

test("the home grow seed menu keeps its original four base styles", () => {
  assert.equal(
    growAction(
      "adult",
      fresh(),
      { kind: "plant", plot: 0, strain: "mango-mosaic" },
      start,
    ),
    null,
  );
});
