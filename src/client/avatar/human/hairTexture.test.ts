// The low-detail hair texture twins: URL choice and the files behind it.
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { HAIR_WITH_LOW_TEXTURES, hairTextureUrl } from "./hairTexture.ts";

const DIR = new URL("../../../../public/models/doll/", import.meta.url);

test("low detail wears the 1024 px twin, high keeps the authored maps", () => {
  assert.equal(
    hairTextureUrl("/models/doll/hair-bob.glb", "low"),
    "/models/doll/hair-bob-1k.glb",
  );
  assert.equal(
    hairTextureUrl("/models/doll/hair-slick-pony-m.glb", "low"),
    "/models/doll/hair-slick-pony-m-1k.glb",
  );
  assert.equal(
    hairTextureUrl("/models/doll/hair-bob.glb", "high"),
    "/models/doll/hair-bob.glb",
  );
});

test("styles without a twin, other parts and far twins are untouched", () => {
  for (const url of [
    "/models/doll/hair-afro.glb", // maps already 1024 px or less
    "/models/doll/hair-bob-lo.glb",
    "/models/doll/top-bob.glb",
  ])
    assert.equal(hairTextureUrl(url, "low"), url);
});

test("every listed style has both twins, and every twin is listed", () => {
  for (const id of HAIR_WITH_LOW_TEXTURES)
    for (const suffix of ["", "-m"]) {
      assert.ok(existsSync(new URL(`hair-${id}${suffix}-1k.glb`, DIR)), id);
      // the URL the client requests resolves under public/ too
      const url = hairTextureUrl(`/models/doll/hair-${id}${suffix}.glb`, "low");
      assert.match(url, /-1k\.glb$/);
      assert.ok(
        existsSync(new URL(`../../../../public${url}`, import.meta.url)),
        url,
      );
    }
  const onDisk = readdirSync(DIR)
    .map((f) => /^hair-(.+?)(-m)?-1k\.glb$/.exec(f)?.[1])
    .filter((id): id is string => id !== undefined);
  for (const id of onDisk) assert.ok(HAIR_WITH_LOW_TEXTURES.has(id), id);
});
