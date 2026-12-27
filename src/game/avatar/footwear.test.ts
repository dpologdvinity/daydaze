// Checks the Platform Palace catalog and the shipped meshes for both fits.

import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { buyItem, itemsIn, unlockedLook, wearItem } from "../economy/shop.ts";
import { DEFAULT_LOOK, SHOES, shoesOf, validateLook } from "./look.ts";
import {
  decodeWear,
  encodeWear,
  GARMENTS,
  gripOf,
  putOn,
  takeOff,
  wearOf,
} from "./wardrobe.ts";

function assertFits(model: string) {
  for (const suffix of ["", "-m", "-lo", "-m-lo"]) {
    const file = `${model}${suffix}.glb`;
    assert.ok(
      existsSync(
        new URL(`../../../public/models/doll/${file}`, import.meta.url),
      ),
      file,
    );
  }
}

test("each footwear style is selectable and has both fits at both detail levels", () => {
  assert.ok(SHOES.length >= 28, "the closet needs at least 25 footwear styles");
  assert.equal(new Set(SHOES.map(({ id }) => id)).size, SHOES.length);
  for (const { id } of SHOES) {
    const look = { ...DEFAULT_LOOK, shoes: id };
    assert.equal(validateLook(look), true, id);
    assert.equal(shoesOf(look), id);
    assertFits(`shoes-${id}`);
  }
});

test("new shoes can be bought from Platform Palace and worn immediately", () => {
  const stock = itemsIn("shoes");
  for (const { id } of SHOES.filter((shoe) => shoe.id !== "sneakers")) {
    const item = stock.find((entry) => entry.id === id);
    assert.ok(item, id);
    const purchase = buyItem({ coins: item.price, wardrobe: [] }, id, "shoes");
    assert.ok(purchase.ok, id);
    assert.equal(purchase.state.coins, 0, id);
    const look = unlockedLook(
      wearItem(DEFAULT_LOOK, item),
      purchase.state.wardrobe,
    );
    assert.equal(shoesOf(look), id);
  }
});

test("a hat and legwear round-trip together and can be removed independently", () => {
  const wear = putOn(
    putOn(wearOf(DEFAULT_LOOK), "leg-warmers", "#303040"),
    "beanie",
    "#525260",
  );
  assert.deepEqual(decodeWear(encodeWear(wear)), wear);
  const withoutHat = takeOff(wear, "hat");
  assert.equal(withoutHat.hat, undefined);
  assert.equal(withoutHat.legwear?.id, "leg-warmers");
  const withoutLegwear = takeOff(wear, "legwear");
  assert.equal(withoutLegwear.legwear, undefined);
  assert.equal(withoutLegwear.hat?.id, "beanie");
  assert.equal(
    putOn(wear, "fishnet-tights", "#111111").legwear?.id,
    "fishnet-tights",
  );
  for (const model of [
    "legwear-crew-socks",
    "legwear-leg-warmers",
    "legwear-sheer-tights",
    "hat-cloche",
    "hat-baseball-cap",
    "hat-newsboy-cap",
    "hat-beanie",
    "hat-bucket-hat",
    "hat-patrol-cap",
    "hat-headscarf",
    "hat-sun-visor",
    "hair-hijab",
  ])
    assertFits(model);
  assert.ok(
    existsSync(
      new URL("../../../public/models/doll/fishnet-mask.webp", import.meta.url),
    ),
  );
});

test("a bag goes on in any color, comes off, and fits both dolls", () => {
  const wear = putOn(wearOf(DEFAULT_LOOK), "shoulder-bag", "#7a3b2e");
  assert.equal(wear.bag?.id, "shoulder-bag");
  assert.deepEqual(decodeWear(encodeWear(wear)), wear);
  // a bag is an accessory: the outfit stays as it was
  assert.deepEqual(takeOff(wear, "bag"), wearOf(DEFAULT_LOOK));
  for (const model of ["bag-shoulder-bag", "bag-handbag", "bag-shopping-bag"])
    assertFits(model);
});

test("belts and scarves go on in any color over any outfit, come off, and fit both dolls", () => {
  const base = wearOf(DEFAULT_LOOK);
  const wear = putOn(
    putOn(putOn(base, "western", "#4a2a18"), "knit-scarf", "#b03050"),
    "shoulder-bag",
    "#222222",
  );
  assert.equal(wear.belt?.id, "western");
  assert.equal(wear.scarf?.id, "knit-scarf");
  assert.deepEqual(decodeWear(encodeWear(wear)), wear);
  // each comes off alone, leaving the rest as it was
  assert.deepEqual(
    takeOff(takeOff(takeOff(wear, "belt"), "scarf"), "bag"),
    base,
  );
  const belts = GARMENTS.filter((g) => g.slot === "belt");
  const scarves = GARMENTS.filter((g) => g.slot === "scarf");
  assert.ok(belts.length >= 8, `${belts.length} belts`);
  assert.ok(scarves.length >= 5, `${scarves.length} scarves`);
  for (const g of [...belts, ...scarves]) assertFits(`${g.slot}-${g.id}`);
});

test("carried bags hang in the hand with a grip, and fit both dolls", () => {
  const carried = GARMENTS.filter((g) => g.slot === "bag" && gripOf(g.id));
  assert.ok(carried.length >= 8, `${carried.length} carried bags`);
  for (const g of carried) assertFits(`bag-${g.id}`);
  // a clutch lies flat in the hand, a tote hangs from a closed fist
  assert.equal(gripOf("clutch"), "clutch");
  assert.equal(gripOf("tote"), "handle");
  // shoulder bags and everything else leave the hand open
  assert.equal(gripOf("shoulder-bag"), null);
  assert.equal(gripOf("western"), null);
  assert.equal(gripOf(undefined), null);
  const wear = putOn(wearOf(DEFAULT_LOOK), "briefcase", "#2a2a2a");
  assert.deepEqual(decodeWear(encodeWear(wear)), wear);
});
