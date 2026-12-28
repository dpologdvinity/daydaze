// Each mature crop has a licensed, self-contained model in all three tiers.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readGlb } from "../../../scripts/pruneMorphs.ts";
import { CREDITS } from "../core/credits.ts";
import { CROP_IDS, type CropId } from "../venues/outdoors/farm.ts";
import { isRecord } from "../core/typed.ts";

const SOURCES: Record<CropId, string> = {
  carrot: "https://sketchfab.com/3d-models/70ce290a382f413fbc60ceb3fb4ffce2",
  tomato: "https://sketchfab.com/3d-models/e0b559690e384fc0a9f3a05913f609c4",
  corn: "https://sketchfab.com/3d-models/5fd3b104d8104519b061469c365d4974",
  wheat: "https://sketchfab.com/3d-models/16dfae0b9c3d46f5a0c33a8bf4831248",
};

function stats(crop: CropId, detail: "low" | "medium" | "high") {
  const model = readFileSync(
    new URL(
      `../../../public/models/farm/${crop}-ripe-${detail}.glb`,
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

test("mature farm crops have ordered, self-contained LODs and source credits", () => {
  const credits =
    CREDITS.find((group) => group.title === "3D models")?.entries ?? [];
  for (const crop of CROP_IDS) {
    const low = stats(crop, "low");
    const medium = stats(crop, "medium");
    const high = stats(crop, "high");
    assert.ok(low.triangles <= 1250, crop);
    assert.ok(
      low.triangles <= medium.triangles && medium.triangles <= high.triangles,
      crop,
    );
    assert.ok(low.bytes <= medium.bytes && medium.bytes <= high.bytes, crop);
    assert.ok(
      credits.some(
        (entry) => entry.url === SOURCES[crop] && entry.license === "CC-BY 4.0",
      ),
      crop,
    );
  }
});
