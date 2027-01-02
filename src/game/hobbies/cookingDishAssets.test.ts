// Each plated apartment recipe has a licensed, self-contained model in all three tiers.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readGlb } from "../../../scripts/pruneMorphs.ts";
import { CREDITS } from "../core/credits.ts";
import { HOME_RECIPE_IDS, type HomeRecipeId } from "./cooking.ts";

type Dish = HomeRecipeId | "plate";
import { isRecord } from "../core/typed.ts";

const SOURCES: Record<Dish, string> = {
  practice: "https://sketchfab.com/3d-models/15be001f296046aeb1d8908b3fe298a8",
  plate: "https://sketchfab.com/3d-models/5a93416e37804018ba224b355a5edfda",
  "tomato-salad":
    "https://sketchfab.com/3d-models/1dd949d921744fe08f214b373f93bef1",
  "carrot-soup":
    "https://sketchfab.com/3d-models/96ad3cd8ede34667ba5b4819cc4335f8",
  "pepper-flatbread":
    "https://sketchfab.com/3d-models/d4fccd84036e4171814f52f35a3208bd",
  "strawberry-tart":
    "https://sketchfab.com/3d-models/90d9f12e0bf54f3d833d9db3ad7614bc",
  "roast-vegetables":
    "https://sketchfab.com/3d-models/4105a5b4ff044283a422b6800fa70065",
  "garden-salsa":
    "https://sketchfab.com/3d-models/ade43c458f9b4470b2e9a18f122b463a",
};

function stats(dish: Dish, detail: "low" | "medium" | "high") {
  const model = readFileSync(
    new URL(
      `../../../public/models/food/cooking-dish-${dish}-${detail}.glb`,
      import.meta.url,
    ),
  );
  assert.equal(model.readUInt32LE(4), 2);
  assert.equal(model.readUInt32LE(8), model.length);
  const { json, bin } = readGlb(model);
  assert.ok(bin.length > 0);
  const doc: unknown = json;
  assert.ok(isRecord(doc));
  assert.ok(
    doc.skins === undefined ||
      (Array.isArray(doc.skins) && doc.skins.length === 0),
  );
  assert.ok(Array.isArray(doc.buffers) && doc.buffers.length > 0);
  const buffers: readonly unknown[] = doc.buffers;
  for (const buffer of buffers) {
    assert.ok(isRecord(buffer) && !Object.hasOwn(buffer, "uri"));
  }
  if (Array.isArray(doc.images)) {
    const images: readonly unknown[] = doc.images;
    for (const image of images) {
      assert.ok(isRecord(image) && !Object.hasOwn(image, "uri"));
    }
  }
  let triangles = 0;
  for (const mesh of json.meshes) {
    for (const part of mesh.primitives) {
      assert.ok(isRecord(part));
      assert.ok(part.mode === undefined || part.mode === 4);
      const attributes: unknown = part.attributes;
      assert.ok(isRecord(attributes));
      const index: unknown = part.indices ?? attributes.POSITION;
      assert.ok(typeof index === "number");
      const accessor: unknown = json.accessors[index];
      assert.ok(isRecord(accessor));
      assert.ok(typeof accessor.count === "number" && accessor.count % 3 === 0);
      triangles += accessor.count / 3;
    }
  }
  assert.ok(triangles > 0);
  return { triangles, bytes: model.length };
}

test("plated home recipes have ordered, self-contained LODs and source credits", () => {
  const credits =
    CREDITS.find((group) => group.title === "3D models")?.entries ?? [];
  for (const dish of [...HOME_RECIPE_IDS, "plate"] as const) {
    const low = stats(dish, "low");
    const medium = stats(dish, "medium");
    const high = stats(dish, "high");
    assert.ok(low.triangles <= 1600, dish);
    assert.ok(
      low.triangles <= medium.triangles && medium.triangles <= high.triangles,
      dish,
    );
    assert.ok(low.bytes <= medium.bytes && medium.bytes <= high.bytes, dish);
    assert.ok(
      credits.some(
        (entry) => entry.url === SOURCES[dish] && entry.license === "CC-BY 4.0",
      ),
      dish,
    );
  }
});
