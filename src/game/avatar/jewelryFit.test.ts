// Layer selection for jewelry on the actual worn garment's measured coverage.
import assert from "node:assert/strict";
import { test } from "node:test";
import { jewelryFit, type JewelryFitProfile } from "./jewelryFit.ts";
import type { Wear } from "./wardrobe.ts";

const profile: JewelryFitProfile = {
  garments: {
    tee: { neckline: 0.02, sleeveL: false, sleeveR: false },
    bandeau: { neckline: 0.16, sleeveL: false, sleeveR: false },
    "velour-hoodie": { neckline: 0.08, sleeveL: true, sleeveR: true },
    puffer: { neckline: 0.03, sleeveL: true, sleeveR: false },
  },
  drops: { heart: 0.13, "velvet-choker": -0.01 },
};
const tee: Wear = { top: { id: "tee", color: "#ffffff" } };
const bandeau: Wear = { top: { id: "bandeau", color: "#ffffff" } };
const puffer: Wear = { outer: { id: "puffer", color: "#ffffff" } };
const hoodie: Wear = { top: { id: "velour-hoodie", color: "#ffffff" } };

test("a necklace lifts over the outermost layer that covers its drop", () => {
  assert.equal(jewelryFit("heart", "chest", {}, profile), null);
  assert.equal(jewelryFit("heart", "chest", tee, profile), "over_top");
  assert.equal(jewelryFit("heart", "chest", bandeau, profile), null);
  assert.equal(
    jewelryFit("heart", "chest", { ...tee, ...puffer }, profile),
    "over_outer",
  );
  assert.equal(
    jewelryFit("velvet-choker", "neck", { ...tee, ...puffer }, profile),
    null,
  );
  const open = {
    ...profile,
    garments: {
      ...profile.garments,
      puffer: { neckline: null, sleeveL: true, sleeveR: true },
    },
  };
  assert.equal(
    jewelryFit("heart", "chest", { ...tee, ...puffer }, open),
    "over_top",
  );
});

test("wrist jewelry follows covered wrists independently and other slots stay on skin", () => {
  assert.equal(jewelryFit("watch-classic", "wristL", tee, profile), null);
  assert.equal(
    jewelryFit("watch-classic", "wristL", hoodie, profile),
    "over_sleeve",
  );
  assert.equal(
    jewelryFit("watch-classic", "wristL", puffer, profile),
    "over_sleeve",
  );
  assert.equal(jewelryFit("watch-classic", "wristR", puffer, profile), null);
  assert.equal(
    jewelryFit("watch-classic", "wristR", { ...hoodie, ...puffer }, profile),
    "over_sleeve",
  );
  assert.equal(jewelryFit("stud", "lobeL", hoodie, profile), null);
  assert.equal(jewelryFit("box-chain", "chest", tee, profile), null);
});
