// Property previews and purchases: free housing, real benefits and saved ownership.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
import { HOLDINGS } from "../economy/holdings.ts";
import { payHobbyMilestones } from "../progression/hobbyRewards.ts";
import {
  mergeApartmentOwnership,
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
