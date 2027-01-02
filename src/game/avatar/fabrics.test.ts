// The fabric catalog: unique ids, and a file behind every file fabric.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { FABRICS, defaultFabric, fabric } from "./fabrics.ts";

test("fabric ids are unique and look up", () => {
  assert.equal(new Set(FABRICS.map((f) => f.id)).size, FABRICS.length);
  assert.ok(FABRICS.length >= 16);
  for (const f of FABRICS) {
    assert.equal(fabric(f.id), f);
    if (f.fileId) {
      const shared = fabric(f.fileId);
      assert.equal(shared?.kind, "file");
      assert.equal(shared?.fileId, undefined);
    }
  }
  assert.equal(fabric("nope"), undefined);
});

test("every file fabric has its color and normal map", () => {
  for (const f of FABRICS.filter((f) => f.kind === "file"))
    for (const name of [
      `${f.fileId ?? f.id}.webp`,
      `${f.fileId ?? f.id}_n.webp`,
      ...(f.surface ? [`${f.fileId ?? f.id}_rm.webp`] : []),
    ])
      assert.ok(
        existsSync(
          new URL(`../../../public/textures/fabrics/${name}`, import.meta.url),
        ),
        name,
      );
});

test("authored cloth material names select the shared PBR weaves", () => {
  assert.equal(defaultFabric("silk_scarf"), "silk");
  for (const name of ["cloth", "canvas", "velour"])
    assert.equal(defaultFabric(name), "cotton");
  for (const name of [
    "leather",
    "denim",
    "fur",
    "sequin",
    "satin",
    "mesh",
    "wool",
    "knit",
  ])
    assert.equal(defaultFabric(name + "_garment"), name);
  assert.equal(defaultFabric("plaid"), undefined);
  assert.equal(defaultFabric("hardware-gold"), undefined);
  assert.equal(defaultFabric(undefined), undefined);
});
