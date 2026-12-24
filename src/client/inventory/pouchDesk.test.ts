// The pouch action reads the latest wallet and inventory before consuming an item.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setActiveTier } from "../../game/age.ts";
import { clearDoses, dosesOnboard } from "../effects/high.ts";
import { smokeStore } from "../effects/smokeEffect.ts";
import { pouchDesk, takeFromPouch, type PouchSave } from "./pouchDesk.ts";

const initialDesk = pouchDesk.get();
const initialSmoke = smokeStore.get();

test.afterEach(() => {
  setActiveTier("teen");
  clearDoses();
  pouchDesk.set(initialDesk);
  smokeStore.set(initialSmoke);
});

test("using a previously selected item preserves newer pouch and wallet state", () => {
  setActiveTier("adult");
  const committed: PouchSave[] = [];
  pouchDesk.set({
    inventory: { "joint-hybrid": 1 },
    coins: 50,
    giftDay: 2,
    commit: (next) => committed.push(next),
  });
  // A spot's button can still refer to this item after another action updates the desk.
  const selected = "joint-hybrid";
  pouchDesk.set({
    inventory: { [selected]: 1, "vape-hemp": 2 },
    strainCollection: ["mango-mosaic"],
    coins: 73,
    giftDay: 3,
  });
  assert.equal(takeFromPouch(selected), true);
  assert.equal(takeFromPouch(selected), false);
  assert.deepEqual(committed, [
    {
      inventory: { "vape-hemp": 2 },
      strainCollection: ["mango-mosaic"],
      coins: 73,
      giftDay: 3,
    },
  ]);
  assert.equal(dosesOnboard(), 1);
  assert.equal(smokeStore.get().dose, "joint");
  assert.equal(pouchDesk.get().note, "Used Hybrid joint");
});

test("age gating and a pending grow action prevent consumption and commits", () => {
  const committed: PouchSave[] = [];
  pouchDesk.set({
    inventory: { "vape-hemp": 1 },
    commit: (next) => committed.push(next),
  });
  setActiveTier("teen");
  assert.equal(takeFromPouch("vape-hemp"), false);
  setActiveTier("adult");
  pouchDesk.set({ growPending: true });
  assert.equal(takeFromPouch("vape-hemp"), false);
  assert.deepEqual(pouchDesk.get().inventory, { "vape-hemp": 1 });
  assert.deepEqual(committed, []);
  assert.equal(dosesOnboard(), 0);
  assert.equal(smokeStore.get().dose, null);

  pouchDesk.set({ growPending: false });
  assert.equal(takeFromPouch("vape-hemp"), true);
  assert.equal(takeFromPouch("vape-hemp"), false);
  assert.equal(committed.length, 1);
  assert.deepEqual(pouchDesk.get().inventory, {});
  assert.equal(dosesOnboard(), 1);
  assert.equal(smokeStore.get().dose, "vape");
});
