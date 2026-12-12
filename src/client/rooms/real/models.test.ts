// Every Poly Haven model the real shops load (`<ShopSet model=...>`)
// ships in public/models/shops/ and has a credit.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CREDITS } from "../../../game/credits.ts";

const ROOMS = [
  "Florist.tsx",
  "Bookshop.tsx",
  "VinylVault.tsx",
  "VideoStore.tsx",
  "ThriftTemple.tsx",
  "Market.tsx",
  "SurfShack.tsx",
  "Salon.tsx",
  "Pottery.tsx",
  "Gallery.tsx",
];
const FOLDER = new URL("../../../../public/models/shops/", import.meta.url);

/** The model ids each shop's ShopSet elements name. */
function used(): Set<string> {
  const ids = new Set<string>();
  for (const file of ROOMS) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    for (const m of src.matchAll(/<ShopSet[^>]*?model="([^"]+)"/gs))
      if (m[1]) ids.add(m[1]);
  }
  return ids;
}

test("every model a shop loads ships and is credited", () => {
  const urls = CREDITS.flatMap((g) => g.entries.map((e) => e.url));
  const ids = used();
  assert.ok(ids.size >= 10, "the shops use their models");
  for (const id of ids) {
    assert.ok(existsSync(new URL(`${id}.glb`, FOLDER)), `${id}.glb is missing`);
    assert.ok(
      urls.includes(`https://polyhaven.com/a/${id}`),
      `${id} has no credit`,
    );
  }
});
