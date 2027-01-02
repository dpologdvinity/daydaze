// Property previews and purchases: free housing, real benefits and saved ownership.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
import { HOLDINGS } from "../economy/holdings.ts";
import { payHobbyMilestones } from "../progression/hobbyRewards.ts";
import {
  mergeApartmentOwnership,
  mergePropertyFurnishings,
  propertyOffer,
  purchaseApartment,
  withOwnerFurnishings,
} from "./propertyCatalog.ts";

test("free apartment stays available and dream properties are preview-only", () => {
  const save = createDefaultSave("Mango");
  assert.equal(propertyOffer("apartment", save).remaining, 400);
  assert.equal(propertyOffer("apartment", save).canBuy, false);
  assert.equal(propertyOffer("house", { ...save, coins: 20000 }).canBuy, false);
  assert.equal(
    propertyOffer("penthouse", { ...save, coins: 20000 }).canBuy,
    false,
  );
  assert.equal(
    propertyOffer("penthouse", save).price,
    HOLDINGS.penthouse.price,
  );
});

test("apartment ownership pays once and grants usable furnishing inventory", () => {
  const save = { ...createDefaultSave("Mango"), coins: 500 };
  const purchased = purchaseApartment(save, 100);
  assert.ok(purchased);
  assert.equal(purchased.coins, 0);
  assert.equal(purchased.holdings?.apartment?.level, 1);
  assert.equal(purchased.stash["wall-neon"], 1);
  assert.equal(purchased.stash["sofa-corner"], 1);
  assert.deepEqual(purchased.home, save.home);
  assert.equal(purchaseApartment(purchased, 101), null);
  assert.equal(purchaseApartment({ ...save, coins: 499 }, 100), null);
  const paid = payHobbyMilestones(purchased);
  assert.equal(paid.progression.xp.hustle, 100);
  assert.equal(payHobbyMilestones(paid), paid);
  assert.deepEqual(loadSave(serializeSave(paid), "Mango"), paid);
});

test("owner package never removes existing stock or duplicates the grant", () => {
  const save = {
    ...createDefaultSave("Mango"),
    coins: 500,
    stash: { "wall-neon": 3 },
  };
  const purchased = purchaseApartment(save, 100);
  assert.ok(purchased);
  assert.equal(purchased.stash["wall-neon"], 3);
  assert.equal(
    withOwnerFurnishings(purchased.stash, purchased.holdings),
    purchased.stash,
  );
  assert.equal(withOwnerFurnishings(save.stash, undefined), save.stash);
  const malformed = loadSave(
    JSON.stringify({ ...save, holdings: { apartment: { level: 999 } } }),
    "Mango",
  );
  assert.equal(malformed.holdings, undefined);
});

test("another same-profile snapshot retains a paid purchase and debits once", () => {
  const save = { ...createDefaultSave("Mango"), coins: 600 };
  const bought = purchaseApartment(save, 1);
  assert.ok(bought);
  const merged = mergeApartmentOwnership(save, bought);
  assert.equal(merged.coins, bought.coins);
  assert.deepEqual(merged.holdings, bought.holdings);
  assert.equal(mergeApartmentOwnership(merged, bought), merged);
});

test("a paid apartment displays the full savings goal and cannot be bought again", () => {
  const save = { ...createDefaultSave("Mango"), coins: 500 };
  const bought = purchaseApartment(save, 1);
  assert.ok(bought);
  assert.deepEqual(propertyOffer("apartment", bought), {
    price: 500,
    remaining: 0,
    owned: true,
    canBuy: false,
  });
  assert.equal(mergeApartmentOwnership(save, save), save);
});

test("a stale balance cannot go negative when adopting a paid apartment", () => {
  const save = createDefaultSave("Mango");
  const bought = purchaseApartment({ ...save, coins: 500 }, 1);
  assert.ok(bought);
  const merged = mergeApartmentOwnership(save, bought);
  assert.equal(merged.coins, 0);
  assert.equal(merged.stash["rug-round"], 1);
  assert.equal(mergeApartmentOwnership(merged, bought), merged);
});

test("a reloaded owner with an incomplete furnishing stash recovers the package", () => {
  const bought = purchaseApartment(
    { ...createDefaultSave("Mango"), coins: 500 },
    1,
  );
  assert.ok(bought);
  const restored = loadSave(
    JSON.stringify({ ...bought, stash: { bed: 3 } }),
    "Mango",
  );
  assert.equal(restored.stash.bed, 3);
  assert.equal(restored.stash["wall-neon"], 1);
  assert.equal(restored.stash["sofa-corner"], 1);
  assert.equal(restored.stash["rug-round"], 1);
});

test("same-profile property reconciliation applies item edits without restocking existing grants", () => {
  const base = { ...createDefaultSave("Mango"), coins: 600 };
  const bought = purchaseApartment(base, 1);
  assert.ok(bought);
  const current = {
    ...bought,
    stash: { "wall-neon": 1, "sofa-corner": 1, "rug-round": 1, bed: 2 },
  };
  // The cloud has already recorded the bed edit and extra wall neon.
  const cloud = {
    ...bought,
    stash: { ...bought.stash, bed: 2, "wall-neon": 3, "coffee-table": 1 },
  };
  const stash = mergePropertyFurnishings(base, current, cloud);
  assert.equal(stash.sofa, undefined);
  assert.equal(stash.lamp, undefined);
  assert.equal(stash.bed, 2);
  assert.equal(stash["wall-neon"], 3);
  assert.equal(stash["coffee-table"], 1);
  assert.equal(mergePropertyFurnishings(base, bought, cloud), cloud.stash);
});
