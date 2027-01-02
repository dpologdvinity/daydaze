// Every hair style in the closet has its 3D model: the feminine and masculine
// builds, each with a low-poly twin. The two salon styles wear a neighbor's,
// and archived styles wear their replacement's (their own models are in
// archive/hair/).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import {
  ARCHIVED_HAIR,
  CLOSET_HAIR_STYLES,
  HAIR_MODEL,
  HAIR_STYLES,
  hairModelOf,
  hasOriginalHairColor,
  hairColorForStyle,
  hairBowColor,
} from "./look.ts";

test("every hair style has all four model files", () => {
  const missing: string[] = [];
  // bald wears no model at all
  for (const { id } of HAIR_STYLES.filter((h) => h.id !== "bald"))
    for (const suffix of ["", "-m", "-lo", "-m-lo"]) {
      const file = `public/models/doll/hair-${hairModelOf(id)}${suffix}.glb`;
      if (!existsSync(file)) missing.push(file);
    }
  assert.deepEqual(missing, []);
});

test("archived styles leave the closet but still load, as their replacement", () => {
  const closet: string[] = CLOSET_HAIR_STYLES.map((h) => h.id);
  const archived = HAIR_STYLES.filter(({ id }) => !closet.includes(id));
  for (const { id } of archived) {
    const replacement = hairModelOf(id);
    // still a valid id, so saves and online looks that wear it stay valid
    assert.ok(
      HAIR_STYLES.some((h) => h.id === id),
      id,
    );
    assert.ok(!closet.includes(id), `${id} is still in the closet`);
    assert.ok(closet.includes(replacement), `${replacement} must be offered`);
    assert.equal(hairModelOf(id), hairModelOf(replacement));
    // its own models are archived, not shipped
    for (const suffix of ["", "-m", "-lo", "-m-lo"]) {
      assert.ok(!existsSync(`public/models/doll/hair-${id}${suffix}.glb`));
      assert.ok(existsSync(`archive/hair/models/hair-${id}${suffix}.glb`));
    }
    assert.ok(!existsSync(`public/closet/hair-${id}.webp`));
  }
  assert.deepEqual(Object.keys(ARCHIVED_HAIR).sort(), [
    "box-braids",
    "braids",
    "butterfly",
    "locs",
    "ponytail",
  ]);
  // a model alias never points at another alias or an archived style
  for (const model of Object.values(HAIR_MODEL))
    assert.equal(hairModelOf(model), model);
});

test("the textured styles are in the closet", () => {
  const ids: string[] = CLOSET_HAIR_STYLES.map((h) => h.id);
  for (const id of ["cornrows", "bantu-knots", "twist-out", "puffs"])
    assert.ok(ids.includes(id), id);
});

/** The style ids a table in one of the Blender hair scripts builds: each
 * entry is a line `    "<id>": ...` between `start` and `end`. */
function builtIds(file: string, start: string, end: string): string[] {
  const src = readFileSync(`art/doll/blender/${file}`, "utf8");
  const block = src.slice(src.indexOf(start), src.indexOf(end));
  return [...block.matchAll(/^ {4}"([a-z-]+)": /gm)].map((m) => m[1] ?? "");
}

test("every hair the Blender build makes is in the closet", () => {
  const ids: string[] = HAIR_STYLES.map((h) => h.id);
  for (const [file, start, end, floor] of [
    ["pack_hair.py", "STYLES = {", "# pieces", 5],
    ["doll_hair.py", "COMMUNITY = {", "PROXY |=", 20],
    ["refit_hair.py", "STYLES: dict", "ALPHA_LEVELS =", 8],
  ] as const) {
    const built = builtIds(file, start, end);
    // a floor, so a parse that silently matches nothing fails
    assert.ok(built.length >= floor, `found ${built.length} in ${file}`);
    assert.deepEqual(
      built.filter((id) => !ids.includes(id)),
      [],
      file,
    );
  }
});

test("fetch_hair.sh downloads every model refit_hair.py refits", () => {
  const refit = readFileSync("art/doll/blender/refit_hair.py", "utf8");
  const fetch = readFileSync("art/doll/blender/fetch_hair.sh", "utf8");
  const sources = [...refit.matchAll(/"src": "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(sources.length >= 8, `found ${sources.length} sources`);
  assert.deepEqual(
    sources.filter((src) => !fetch.includes(`"${src ?? ""} `)),
    [],
  );
});

test("original color is available exactly for source-backed hair assets", () => {
  for (const { id } of HAIR_STYLES) {
    if (id === "bald") {
      assert.equal(hasOriginalHairColor(id), false);
      assert.equal(hairColorForStyle(id, "original"), "#1b1014");
      continue;
    }
    const model: string = hairModelOf(id);
    for (const suffix of ["", "-m", "-lo", "-m-lo"]) {
      const file = `public/models/doll/hair-${model}${suffix}.glb`;
      const bytes = readFileSync(file);
      const gltf = bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString();
      const original = /"name"\s*:\s*"hair_original_/.test(gltf);
      assert.equal(hasOriginalHairColor(id), original, file);
      assert.equal(
        hairColorForStyle(id, "original"),
        original ? "original" : "#1b1014",
      );
      assert.equal(hairColorForStyle(id, "#f1d78f"), "#f1d78f");
    }
  }
});

// Dense full-detail hair can keep compressed geometry in a separate
// buffer. Every referenced file must ship at the declared size.
test("barbarian source geometry companions resolve under the deployment limit", () => {
  const dir = "public/models/doll/";
  for (const suffix of ["", "-m", "-1k", "-m-1k"]) {
    const path = `${dir}hair-barbarian-long${suffix}.glb`;
    const bytes = readFileSync(path);
    const doc: unknown = JSON.parse(
      bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString(),
    );
    assert.ok(typeof doc === "object" && doc !== null && "buffers" in doc);
    assert.ok(Array.isArray(doc.buffers));
    const buffers: unknown[] = doc.buffers;
    const sizes = new Map<number, number>();
    const companions = new Set<number>();
    for (const [index, buffer] of buffers.entries()) {
      assert.ok(typeof buffer === "object" && buffer !== null);
      assert.ok(
        "byteLength" in buffer && typeof buffer.byteLength === "number",
      );
      sizes.set(index, buffer.byteLength);
      if (!("uri" in buffer)) continue;
      assert.equal(typeof buffer.uri, "string");
      const name = String(buffer.uri);
      assert.match(
        name,
        /^hair-barbarian-long(?:-m)?(?:-1k)?-[a-f0-9]{64}-geometry\.bin$/,
      );
      const payload = readFileSync(dir + name);
      assert.equal(payload.length, buffer.byteLength);
      assert.ok(payload.length < 25 * 1024 * 1024);
      assert.ok(
        name.includes(createHash("sha256").update(payload).digest("hex")),
      );
      companions.add(index);
    }
    assert.ok(companions.size >= 1);
    assert.ok("bufferViews" in doc && Array.isArray(doc.bufferViews));
    const referenced = new Set<number>();
    const views: unknown[] = doc.bufferViews;
    for (const view of views) {
      if (typeof view !== "object" || view === null || !("extensions" in view))
        continue;
      const extensions = view.extensions;
      if (
        typeof extensions !== "object" ||
        extensions === null ||
        !("EXT_meshopt_compression" in extensions)
      )
        continue;
      const compressed = extensions.EXT_meshopt_compression;
      assert.ok(typeof compressed === "object" && compressed !== null);
      assert.ok(
        "buffer" in compressed && typeof compressed.buffer === "number",
      );
      assert.ok(
        "byteOffset" in compressed && typeof compressed.byteOffset === "number",
      );
      assert.ok(
        "byteLength" in compressed && typeof compressed.byteLength === "number",
      );
      const size = sizes.get(compressed.buffer);
      assert.ok(size !== undefined);
      assert.ok(
        compressed.byteOffset >= 0 &&
          compressed.byteLength > 0 &&
          compressed.byteOffset + compressed.byteLength <= size,
      );
      if (companions.has(compressed.buffer)) referenced.add(compressed.buffer);
    }
    assert.deepEqual(referenced, companions);
    assert.ok(bytes.length < 25 * 1024 * 1024);
  }
});

test("a separately dyeable bow has an authored tie material on both bodies and distances", () => {
  for (const { id } of HAIR_STYLES) {
    if (!hairBowColor(id)) continue;
    for (const suffix of ["", "-m", "-lo", "-m-lo"]) {
      const file = `public/models/doll/hair-${hairModelOf(id)}${suffix}.glb`;
      const bytes = readFileSync(file);
      const gltf = bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString();
      assert.match(gltf, /"name"\s*:\s*"hair_original_[^"]+_tie"/, file);
    }
  }
});

test("Polybit near hair preserves every original blend layer and merges layers for crowds", () => {
  for (const [style, nearLayers, farLayers] of [
    ["polybit-waves", 3, 1],
    ["polybit-pony", 10, 2],
  ] as const) {
    for (const body of ["", "-m"]) {
      for (const [suffix, layers] of [
        ["", nearLayers],
        ["-1k", nearLayers],
        ["-lo", farLayers],
      ] as const) {
        const file = `public/models/doll/hair-${style}${body}${suffix}.glb`;
        const bytes = readFileSync(file);
        const gltf = bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString();
        assert.equal(
          [...gltf.matchAll(/"hair_source_layer"\s*:/g)].length,
          layers,
          file,
        );
      }
    }
  }
});
