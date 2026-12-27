// The original-density wardrobe variants are a Realistic-only option.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { SHOES } from "../../../game/avatar/look.ts";
import { GARMENTS, garmentAsset } from "../../../game/avatar/wardrobe.ts";
import { test } from "node:test";
import { highDetailUrl } from "./highDetail.ts";

test("Realistic selects a detailed variant while other tiers keep the regular model", () => {
  const female = "/models/doll/dress-elvs-goddess-dress8.glb";
  const male = "/models/doll/shoes-pirate-boots-m.glb";
  assert.equal(highDetailUrl(female, true), female.replace(".glb", "-hi.glb"));
  assert.equal(highDetailUrl(male, true), male.replace(".glb", "-hi.glb"));
  assert.equal(highDetailUrl(female, false), female);
  assert.equal(highDetailUrl(male, false), male);
  const existing = "/models/doll/top-tee.glb";
  assert.equal(highDetailUrl(existing, true), existing);
});

test("every selected source-density model exists for both builds", () => {
  const models = [
    ...GARMENTS.map((g) => garmentAsset(g.slot, g.id).model),
    ...SHOES.map(({ id }) => `shoes-${id}`),
  ];
  for (const model of models)
    for (const suffix of ["", "-m"]) {
      const url = `/models/doll/${model}${suffix}.glb`;
      const high = highDetailUrl(url, true);
      if (high !== url)
        assert.ok(
          existsSync(new URL(`../../../../public${high}`, import.meta.url)),
          high,
        );
    }
});
