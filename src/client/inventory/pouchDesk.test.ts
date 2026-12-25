// The pouch action reads the latest wallet and inventory before consuming an item.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setActiveTier } from "../../game/age.ts";
import { clearDoses, dosesOnboard } from "../effects/high.ts";
import { smokeStore } from "../effects/smokeEffect.ts";
import { dayOf } from "../../game/challenges.ts";
import { emptyGrow, type GrowWallet } from "../../game/home/grow.ts";
import { MAX_TOTAL, dealerStock, giftFor } from "../../game/inventory.ts";
import { endVisit, visitFriend } from "../net/home.ts";
import {
  buy,
  pouchDesk,
  takeFromPouch,
  takeGift,
  tendGrow,
  type PouchSave,
} from "./pouchDesk.ts";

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

const NOW = Date.UTC(2026, 11, 25, 12);

test("buying a named strain spends coins, fills the pouch and discovers it once", () => {
  setActiveTier("adult");
  const committed: PouchSave[] = [];
  pouchDesk.set({
    inventory: {},
    strainCollection: [],
    coins: 25,
    giftDay: 0,
    commit: (next) => committed.push(next),
  });
  assert.equal(buy("dispensary", "joint-mango-mosaic"), true);
  assert.equal(pouchDesk.get().coins, 15);
  assert.deepEqual(pouchDesk.get().inventory, { "joint-mango-mosaic": 1 });
  assert.deepEqual(pouchDesk.get().strainCollection, ["mango-mosaic"]);
  assert.match(pouchDesk.get().note, /New strain discovered/);
  assert.equal(committed.length, 1);
  // the same strain again is no new discovery
  assert.equal(buy("dispensary", "joint-mango-mosaic"), true);
  assert.doesNotMatch(pouchDesk.get().note, /New strain/);
  assert.equal(pouchDesk.get().coins, 5);
  // hemp from the gas station is bought but is not a named strain
  assert.equal(buy("gas", "joint-hemp"), true);
  assert.equal(pouchDesk.get().strainCollection.length, 1);
});

test("buying fails when it is off the menu, too dear, closed or full", () => {
  setActiveTier("adult");
  const committed: PouchSave[] = [];
  pouchDesk.set({
    inventory: {},
    coins: 1,
    commit: (next) => committed.push(next),
  });
  assert.equal(buy("gas", "joint-hemp"), false, "too dear");
  pouchDesk.set({ coins: 500 });
  assert.equal(
    buy("gas", "joint-hybrid"),
    false,
    "dispensary item at the gas station",
  );
  // the street sells only today's stock
  const today = dealerStock(dayOf(Date.now()))[0];
  assert.ok(today);
  const stock = new Set(dealerStock(dayOf(Date.now())).map((m) => m.id));
  const off = [
    "joint-hybrid",
    "joint-sativa",
    "vape-indica",
    "edible-indica",
  ].find((id) => !stock.has(id));
  if (off) assert.equal(buy("street", off), false);
  assert.equal(buy("street", today.id), true);
  setActiveTier("teen");
  assert.equal(buy("gas", "joint-hemp"), false, "13+ never buys");
  setActiveTier("adult");
  pouchDesk.set({ growPending: true });
  assert.equal(
    buy("gas", "joint-hemp"),
    false,
    "a pending grow action holds the desk",
  );
  assert.equal(committed.length, 1);
});

test("taking a thing that is not in the pouch, or has no item, does nothing", () => {
  setActiveTier("adult");
  pouchDesk.set({ inventory: {} });
  assert.equal(takeFromPouch("joint-hybrid"), false);
});

test("the friend's gift is claimed once a day, and says why when it is not", () => {
  setActiveTier("adult");
  const committed: PouchSave[] = [];
  const today = dayOf(NOW);
  pouchDesk.set({
    inventory: {},
    giftDay: today - 1,
    coins: 4,
    commit: (next) => committed.push(next),
  });
  const got = takeGift(NOW);
  assert.equal(got, giftFor(today));
  assert.equal(pouchDesk.get().giftDay, today);
  assert.match(pouchDesk.get().note, /Your friend gave you a/);
  assert.equal(committed.length, 1);
  // already claimed today
  assert.equal(takeGift(NOW), null);
  assert.equal(pouchDesk.get().note, "Come back tomorrow");
  // a full pouch keeps the day unspent
  pouchDesk.set({
    inventory: Object.fromEntries(
      ["joint-hybrid", "joint-sativa", "joint-indica", "vape-hemp"].map(
        (id) => [id, MAX_TOTAL / 3],
      ),
    ),
    giftDay: today - 1,
  });
  assert.equal(takeGift(NOW), null);
  assert.equal(pouchDesk.get().note, "Your pouch is full");
  assert.equal(pouchDesk.get().giftDay, today - 1);
  setActiveTier("teen");
  assert.equal(takeGift(NOW), null);
});

/** A grow desk whose commit applies the change to a wallet, like App does. */
function growDesk(overrides: Partial<ReturnType<typeof pouchDesk.get>> = {}) {
  const wallet: { current: GrowWallet } = {
    current: { grow: emptyGrow(), coins: 30, inventory: {} },
  };
  pouchDesk.set({
    atOwnHome: true,
    growPending: false,
    commitGrow: async (change) => {
      const next = change(wallet.current);
      if (!next) return false;
      wallet.current = next;
      return true;
    },
    ...overrides,
  });
  return wallet;
}

test("tending the home garden plants through the desk and releases it after", async () => {
  setActiveTier("adult");
  const wallet = growDesk();
  const ok = await tendGrow({ kind: "plant", plot: 0, strain: "hybrid" }, NOW);
  assert.equal(ok, true);
  assert.equal(wallet.current.grow[0]?.strain, "hybrid");
  assert.equal(wallet.current.coins, 22);
  assert.equal(pouchDesk.get().growPending, false);
  // a rejected action (the plot is taken) is false and still releases the desk
  assert.equal(
    await tendGrow({ kind: "plant", plot: 0, strain: "hybrid" }, NOW),
    false,
  );
  assert.equal(pouchDesk.get().growPending, false);
});

test("a harvest leaves a note, and the desk is released if the commit throws", async () => {
  setActiveTier("adult");
  growDesk({ commitGrow: async () => true });
  assert.equal(await tendGrow({ kind: "harvest", plot: 0 }, NOW), true);
  assert.equal(pouchDesk.get().note, "Harvest added to your pouch");
  growDesk({
    commitGrow: async () => {
      throw new Error("save failed");
    },
  });
  await assert.rejects(
    tendGrow({ kind: "water", plot: 0 }, NOW),
    /save failed/,
  );
  assert.equal(pouchDesk.get().growPending, false);
});

test("the garden is closed away from your own home, mid-visit, or with a pending action", async () => {
  setActiveTier("adult");
  const action = { kind: "water", plot: 0 } as const;
  growDesk({ atOwnHome: false });
  assert.equal(await tendGrow(action, NOW), false);
  growDesk({ commitGrow: null });
  assert.equal(await tendGrow(action, NOW), false);
  growDesk({ growPending: true });
  assert.equal(await tendGrow(action, NOW), false);
  growDesk();
  visitFriend({ id: "pal", name: "Pal" });
  try {
    assert.equal(await tendGrow(action, NOW), false);
  } finally {
    endVisit();
  }
});
