// Runtime hobby props must ship self-contained GLBs at each requested detail level.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readGlb } from "../../../scripts/pruneMorphs.ts";
import { CREDITS } from "../core/credits.ts";
import { CITY_FINDS } from "../city/events/finds.ts";
import { FIND_MODELS } from "../../client/rooms/shared/hobbyModels.ts";
import { isRecord } from "../core/typed.ts";

// The model stems used by HobbyProp, the farm basket, kitchen tomato and zoo trophy.
const PROPS = [
  [
    "hobbies/bell-charm",
    "https://sketchfab.com/3d-models/2fec2160df7d4951aa7e1deff63528c8",
  ],
  [
    "hobbies/bicycle-pin",
    "https://sketchfab.com/3d-models/324270384dde4ca39bcb599b9fb41c8d",
  ],
  [
    "hobbies/city-postcard",
    "https://sketchfab.com/3d-models/90208ece458d4ad59825b1c36ff4decc",
  ],
  [
    "hobbies/copper-token",
    "https://sketchfab.com/3d-models/6df1a884ad494955ba1299db923d06fb",
  ],
  [
    "hobbies/flower-button",
    "https://sketchfab.com/3d-models/afc261b43a364dcfaeb03c9efb7a9c05",
  ],
  [
    "hobbies/friend-postcard",
    "https://sketchfab.com/3d-models/36495a654e3b481db2dfb7e8a3b123a4",
  ],
  [
    "hobbies/leaf-fossil",
    "https://sketchfab.com/3d-models/1ba2c73654fe46ebae84403578e8961c",
  ],
  [
    "hobbies/moon-pin",
    "https://sketchfab.com/3d-models/8a1125c8400045fd904d03ffa7dd769b",
  ],
  [
    "hobbies/pearl-button",
    "https://sketchfab.com/3d-models/0bc3245e6d004c6aa82e091960a82023",
  ],
  [
    "hobbies/shell-fossil",
    "https://sketchfab.com/3d-models/cd1d6c32ebc24ea3a1ca76f3352ab5a6",
  ],
  [
    "hobbies/silver-token",
    "https://sketchfab.com/3d-models/936b10e8b09f4fee91e996ac8752871a",
  ],
  [
    "hobbies/star-charm",
    "https://sketchfab.com/3d-models/c23e91ab16e0450e8832d7bd4baaa326",
  ],
  [
    "hobbies/street-lamp",
    "https://sketchfab.com/3d-models/d4006d2762ab434cb262d46d69433f1f",
  ],
  [
    "hobbies/travel-stamp",
    "https://sketchfab.com/3d-models/cfdbc2a701d1456faad2fa2f42617ffa",
  ],
  [
    "hobbies/garden-stamp",
    "https://sketchfab.com/3d-models/cfdbc2a701d1456faad2fa2f42617ffa",
  ],
  [
    "hobbies/festival-stamp",
    "https://sketchfab.com/3d-models/cfdbc2a701d1456faad2fa2f42617ffa",
  ],
  [
    "hobbies/basket",
    "https://sketchfab.com/3d-models/8f1a56956f5d454fa67c637a707fc9b0",
  ],
  [
    "hobbies/bobber",
    "https://sketchfab.com/3d-models/bf30a035c30340c3a0e3db1c7788a3a5",
  ],
  [
    "hobbies/button",
    "https://sketchfab.com/3d-models/c43d7365730c4d15ad20181b31d4d363",
  ],
  [
    "hobbies/camera",
    "https://sketchfab.com/3d-models/6b166fb7157f4416b4bd509484c98696",
  ],
  [
    "hobbies/charm",
    "https://sketchfab.com/3d-models/b32a5eb14d304a1b9b02eedadbfa49d7",
  ],
  [
    "hobbies/cutting-board",
    "https://sketchfab.com/3d-models/90ca8b84767543f8aee1427954df4323",
  ],
  [
    "hobbies/fossil",
    "https://sketchfab.com/3d-models/4690d103c9ac40dbab64cd4a096e135c",
  ],
  [
    "hobbies/pin",
    "https://sketchfab.com/3d-models/28ac69c31023476cb568d68b24a35d27",
  ],
  [
    "hobbies/postcard",
    "https://sketchfab.com/3d-models/303f54d7a6e84aad9af3f341c2fa4ad7",
  ],
  [
    "hobbies/pot",
    "https://sketchfab.com/3d-models/c2acd4b4956c4a04a7bd7402bf918743",
  ],
  [
    "hobbies/reel",
    "https://sketchfab.com/3d-models/ac429a9eefc84591bcd1ed0fed1b07fd",
  ],
  [
    "hobbies/stamps",
    "https://sketchfab.com/3d-models/cfdbc2a701d1456faad2fa2f42617ffa",
  ],
  [
    "hobbies/tea-cup",
    "https://sketchfab.com/3d-models/eec2cfa2536d42239b3b3c1ca2021c51",
  ],
  [
    "hobbies/token",
    "https://sketchfab.com/3d-models/3f9bc2a0d4c04b548799c5a10ac08be3",
  ],
  [
    "farm/harvest-basket",
    "https://sketchfab.com/3d-models/fruit-and-vegetable-basket-426cae0261f14f518210bd9253d48f80",
  ],
  [
    "food/cooking-tomato",
    "https://sketchfab.com/3d-models/heirloom-tomato-72f284b2cbfd4a2192e35764195b4ae7",
  ],
  [
    "zoo/pet-trophy",
    "https://sketchfab.com/3d-models/gold-trophy-a0dfdd95d7bf4de0903df5737c85b392",
  ],
] as const;

function modelStats(path: string) {
  const bytes = readFileSync(
    new URL(`../../../public/models/${path}.glb`, import.meta.url),
  );
  assert.equal(bytes.readUInt32LE(4), 2, path);
  assert.equal(bytes.readUInt32LE(8), bytes.length, path);
  const { json, bin } = readGlb(bytes);
  assert.ok(bin.length > 0, path);
  assert.equal(28 + bytes.readUInt32LE(12) + bin.length, bytes.length, path);
  const doc: unknown = json;
  assert.ok(isRecord(doc));
  assert.ok(Array.isArray(doc.buffers) && doc.buffers.length > 0, path);
  const buffers: readonly unknown[] = doc.buffers;
  for (const buffer of buffers) {
    assert.ok(isRecord(buffer) && !Object.hasOwn(buffer, "uri"), path);
  }
  if (Array.isArray(doc.images)) {
    const images: readonly unknown[] = doc.images;
    for (const image of images) {
      assert.ok(
        isRecord(image) &&
          typeof image.bufferView === "number" &&
          !Object.hasOwn(image, "uri"),
        path,
      );
    }
  }
  const triangles = json.meshes.reduce((total, mesh) => {
    assert.ok(mesh.primitives.length > 0, path);
    for (const part of mesh.primitives) {
      assert.ok(isRecord(part), path);
      assert.ok(part.mode === undefined || part.mode === 4, path);
      const attributes: unknown = part.attributes;
      assert.ok(isRecord(attributes), path);
      const position = attributes.POSITION;
      assert.ok(typeof position === "number", path);
      const index = part.indices ?? position;
      assert.ok(typeof index === "number", path);
      const accessor = json.accessors[index];
      assert.ok(isRecord(accessor), path);
      const count = accessor.count;
      assert.ok(
        typeof count === "number" && count > 0 && count % 3 === 0,
        path,
      );
      total += count / 3;
    }
    return total;
  }, 0);
  assert.ok(triangles > 0, path);
  return { triangles, bytes: bytes.length };
}

test("every hobby prop's three runtime GLBs are self-contained and ordered by detail", () => {
  const credits =
    CREDITS.find((group) => group.title === "3D models")?.entries ?? [];
  for (const [stem, source] of PROPS) {
    const low = modelStats(stem.startsWith("hobbies/") ? `${stem}-low` : stem);
    const medium = modelStats(`${stem}-medium`);
    const high = modelStats(`${stem}-high`);
    assert.ok(
      low.triangles <= medium.triangles && medium.triangles <= high.triangles,
      stem,
    );
    assert.ok(low.bytes <= medium.bytes && medium.bytes <= high.bytes, stem);
    if (stem.startsWith("hobbies/")) {
      // Thin bicycle spokes and lamp supports need extra distant geometry.
      const lowBudget =
        stem === "hobbies/token"
          ? 4000
          : stem === "hobbies/street-lamp"
            ? 1820
            : stem === "hobbies/bicycle-pin"
              ? 1300
              : 900;
      assert.ok(low.triangles <= lowBudget, stem);
      assert.ok(medium.triangles <= 4000, stem);
    }
    const credit = credits.find((entry) => entry.url === source);
    assert.ok(credit, stem);
    assert.ok(["CC0 1.0", "CC-BY 4.0"].includes(credit.license), stem);
  }
});

test("each named collectible uses a distinct registered display model", () => {
  const names = new Set(CITY_FINDS.map((item) => item.name));
  assert.equal(names.size, 24);
  assert.equal(new Set([...names].map((name) => FIND_MODELS[name])).size, 24);
  const stems = PROPS.map(([stem]) => stem);
  for (const name of names) {
    assert.ok(
      stems.some((stem) => stem === `hobbies/${FIND_MODELS[name]}`),
      name,
    );
  }
});
