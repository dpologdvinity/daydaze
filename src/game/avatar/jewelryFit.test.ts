// Layer selection for jewelry on the actual worn garment's measured coverage.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { JEWELRY } from "./jewelry.ts";
import {
  isJewelryFitProfiles,
  jewelryFitScale,
  jewelryFitVerticalOffset,
  jewelryFit,
  type JewelryFitProfile,
} from "./jewelryFit.ts";
import { GARMENTS, type Wear } from "./wardrobe.ts";

const profile: JewelryFitProfile = {
  garments: {
    tee: {
      neckline: 0.02,
      sleeveL: false,
      sleeveR: false,
      neckClearance: 0.012,
      wristClearanceL: 0,
      wristClearanceR: 0,
    },
    bandeau: {
      neckline: 0.16,
      sleeveL: false,
      sleeveR: false,
      neckClearance: 0.012,
      wristClearanceL: 0,
      wristClearanceR: 0,
    },
    "velour-hoodie": {
      neckline: 0.08,
      sleeveL: true,
      sleeveR: true,
      neckClearance: 0.025,
      wristClearanceL: 0.02,
      wristClearanceR: 0.02,
    },
    puffer: {
      neckline: 0.03,
      sleeveL: true,
      sleeveR: false,
      neckClearance: 0.012,
      wristClearanceL: 0,
      wristClearanceR: 0,
    },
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
      puffer: {
        neckline: null,
        sleeveL: true,
        sleeveR: true,
        neckClearance: 0,
        wristClearanceL: 0.025,
        wristClearanceR: 0.025,
      },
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
    ...["neckClearance", "wristClearanceL", "wristClearanceR"].map((field) => ({
      "": {
        ...profile,
        garments: { tee: { ...profile.garments.tee, [field]: NaN } },
      },
      "-m": profile,
    })),
  ])
    assert.equal(isJewelryFitProfiles(invalid), false);
});

test("a dress's exact opening depth and unknown garments are handled", () => {
  const withDress: JewelryFitProfile = {
    ...profile,
    garments: {
      ...profile.garments,
      sundress: {
        neckline: 0.13,
        sleeveL: false,
        sleeveR: false,
        neckClearance: 0.012,
        wristClearanceL: 0,
        wristClearanceR: 0,
      },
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

test("bulky sleeves and chest thickness scale existing fit targets", () => {
  const thick: JewelryFitProfile = {
    ...profile,
    garments: {
      ...profile.garments,
      puffer: {
        neckline: 0.03,
        sleeveL: true,
        sleeveR: true,
        neckClearance: 0.06,
        wristClearanceL: 0.03,
        wristClearanceR: 0.04,
      },
    },
  };
  assert.equal(jewelryFitScale("over_top", "chest", tee, thick), 1);
  assert.ok(jewelryFitScale("over_outer", "chest", puffer, thick) > 1.5);
  assert.equal(jewelryFitScale("over_sleeve", "wristL", puffer, thick), 4);
  assert.equal(jewelryFitScale("over_sleeve", "wristR", puffer, thick), 5.25);
  assert.equal(jewelryFitScale("over_sleeve", "wristL", {}, thick), 1);
  assert.equal(jewelryFitScale("over_top", "chest", {}, thick), 1);
  assert.equal(jewelryFitScale("over_outer", "chest", {}, thick), 1);
});

test("short collars clear a high neckline without changing an open neck", () => {
  const maleHigh: JewelryFitProfile = {
    ...profile,
    drops: {
      "velvet-choker": 0.002,
      "chain-choker": -0.001,
      heart: 0.06,
      solitaire: 0.027,
    },
    garments: {
      ...profile.garments,
      "velour-hoodie": {
        neckline: 0,
        sleeveL: true,
        sleeveR: true,
        neckClearance: 0.02,
        wristClearanceL: 0,
        wristClearanceR: 0,
      },
    },
  };
  assert.equal(
    jewelryFit("chain-choker", "neck", hoodie, maleHigh),
    "over_top",
  );
  assert.equal(
    jewelryFitVerticalOffset("velvet-choker", "neck", hoodie, maleHigh),
    -0.018,
  );
  assert.equal(
    jewelryFitVerticalOffset("chain-choker", "neck", hoodie, maleHigh),
    -0.021,
  );
  assert.equal(
    jewelryFitVerticalOffset("solitaire", "chest", hoodie, maleHigh),
    -0.018,
  );
  assert.equal(jewelryFitVerticalOffset("heart", "chest", hoodie, maleHigh), 0);
  assert.ok(
    jewelryFitScale("over_top", "neck", hoodie, maleHigh, -0.018) > 2.5,
  );
  assert.equal(
    jewelryFitVerticalOffset("velvet-choker", "neck", bandeau, maleHigh),
    0,
  );
  const highOuter: JewelryFitProfile = {
    ...maleHigh,
    garments: {
      ...maleHigh.garments,
      puffer: {
        neckline: -0.005,
        sleeveL: true,
        sleeveR: true,
        neckClearance: 0.04,
        wristClearanceL: 0.03,
        wristClearanceR: 0.03,
      },
    },
  };
  assert.equal(
    jewelryFitVerticalOffset(
      "solitaire",
      "chest",
      { ...hoodie, ...puffer },
      highOuter,
    ),
    -0.013,
  );

  assert.equal(
    jewelryFitVerticalOffset("solitaire", "chest", tee, maleHigh),
    -0.025,
  );
  assert.equal(
    jewelryFitVerticalOffset("solitaire", "wristL", hoodie, maleHigh),
    0,
  );
  assert.equal(
    jewelryFitVerticalOffset(
      "solitaire",
      "chest",
      { ...hoodie, ...puffer },
      maleHigh,
    ),
    -0.018,
  );
});
