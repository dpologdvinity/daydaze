// Layer selection for jewelry on the actual worn garment's measured coverage.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { JEWELRY } from "./jewelry.ts";
import {
  isJewelryFitProfiles,
  jewelryFit,
  type JewelryFitProfile,
} from "./jewelryFit.ts";
import { GARMENTS, type Wear } from "./wardrobe.ts";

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

test("validates the downloaded fit profiles before use", () => {
  assert.ok(isJewelryFitProfiles({ "": profile, "-m": profile }));
  assert.equal(isJewelryFitProfiles(null), false);
  assert.equal(isJewelryFitProfiles({ "": profile }), false);
  assert.equal(
    isJewelryFitProfiles({
      "": { ...profile, drops: { heart: "bad" } },
      "-m": profile,
    }),
    false,
  );
  assert.equal(
    isJewelryFitProfiles({
      "": {
        ...profile,
        garments: { tee: { neckline: NaN, sleeveL: true, sleeveR: true } },
      },
      "-m": profile,
    }),
    false,
  );
  assert.equal(
    isJewelryFitProfiles({
      "": {
        ...profile,
        garments: { tee: { neckline: null, sleeveL: "true", sleeveR: true } },
      },
      "-m": profile,
    }),
    false,
  );
});

test("invalid profile fields and entries are rejected", () => {
  for (const invalid of [
    {},
    { "-m": profile },
    { "": null, "-m": profile },
    { "": { garments: null, drops: {} }, "-m": profile },
    { "": { garments: "x", drops: {} }, "-m": profile },
    { "": { garments: {}, drops: null }, "-m": profile },
    { "": { garments: {}, drops: "x" }, "-m": profile },
    { "": { garments: {}, drops: { heart: Infinity } }, "-m": profile },
    { "": { garments: { tee: null }, drops: {} }, "-m": profile },
    {
      "": { garments: { tee: { sleeveL: true, sleeveR: true } }, drops: {} },
      "-m": profile,
    },
    {
      "": { garments: { tee: { neckline: 0, sleeveR: true } }, drops: {} },
      "-m": profile,
    },
    {
      "": { garments: { tee: { neckline: 0, sleeveL: true } }, drops: {} },
      "-m": profile,
    },
    {
      "": {
        garments: { tee: { neckline: 0, sleeveL: true, sleeveR: "x" } },
        drops: {},
      },
      "-m": profile,
    },
    { "": profile, "-m": {} },
  ])
    assert.equal(isJewelryFitProfiles(invalid), false);
});

test("a dress's exact opening depth and unknown garments are handled", () => {
  const withDress: JewelryFitProfile = {
    ...profile,
    garments: {
      ...profile.garments,
      sundress: { neckline: 0.13, sleeveL: false, sleeveR: false },
    },
  };
  assert.equal(
    jewelryFit(
      "heart",
      "chest",
      { dress: { id: "sundress", color: "#ffffff" } },
      withDress,
    ),
    "over_top",
  );
  assert.equal(
    jewelryFit(
      "heart",
      "chest",
      { top: { id: "blouse", color: "#ffffff" } },
      withDress,
    ),
    null,
  );
});

test("both body profiles measure every top, dress, outer and neck piece", () => {
  const data: unknown = JSON.parse(
    readFileSync(
      new URL("../../../public/models/doll/jewelry-fit.json", import.meta.url),
      "utf8",
    ),
  );
  assert.ok(isJewelryFitProfiles(data));
  for (const suffix of ["", "-m"] as const) {
    const profile = data[suffix];
    for (const garment of GARMENTS)
      if (
        garment.slot === "top" ||
        garment.slot === "dress" ||
        garment.slot === "outer"
      )
        assert.ok(profile.garments[garment.id], garment.id + suffix);
    for (const piece of JEWELRY)
      if (piece.kind === "collar" || piece.kind === "necklace")
        assert.notEqual(profile.drops[piece.id], undefined, piece.id + suffix);
  }
});
