// Every downloaded model the real shops load (`<ShopSet model=...>`)
// ships in public/models/<dir>/ (shops, or the `dir` it names) and has a credit.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CREDITS } from "../../../game/core/credits.ts";

const ROOMS = [
  "shops/Florist.tsx",
  "shops/Bookshop.tsx",
  "shops/VinylVault.tsx",
  "shops/VideoStore.tsx",
  "shops/ThriftTemple.tsx",
  "shops/Market.tsx",
  "water/SurfShack.tsx",
  "shops/Salon.tsx",
  "activities/Pottery.tsx",
  "activities/Gallery.tsx",
  "activities/Museum.tsx",
  "shops/Dealership.tsx",
  "activities/Galleria.tsx",
  "nightlife/GreenHaze.tsx",
  "activities/Gym.tsx",
  "activities/Courtside.tsx",
  "activities/IceRink.tsx",
  "activities/RollerRink.tsx",
  "activities/Skatepark.tsx",
  "activities/Paintball.tsx",
  "water/MiniGolf.tsx",
];
const MODELS = new URL("../../../../public/models/", import.meta.url);

/** The `dir/model` each shop's ShopSet elements name (dir is "shops" unless
 * the element sets its own). */
function used(): Set<string> {
  const ids = new Set<string>();
  for (const file of ROOMS) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    for (const tag of src.matchAll(/<ShopSet\b[^>]*>/gs)) {
      const model = /model="([^"]+)"/.exec(tag[0])?.[1];
      const dir = /dir="([^"]+)"/.exec(tag[0])?.[1] ?? "shops";
      if (model) ids.add(`${dir}/${model}`);
    }
  }
  return ids;
}

const SKETCHFAB_CREDITS = new Map([
  [
    "green-haze/cannabis-plant",
    "https://sketchfab.com/3d-models/cannabis-sativa-plant-stage-1-e08566610e344b418d387fe5aab41e79",
  ],
  [
    "green-haze/cannabis-bud",
    "https://sketchfab.com/3d-models/canabis-bud-6da4f3bb4c3d464a9139b17acb803ef0",
  ],
  [
    "green-haze/cannabis-joints",
    "https://sketchfab.com/3d-models/cannabis-joints-00b86fecb88f4e5aa9a3f492dfae8448",
  ],
]);

test("every model a shop loads ships and is credited", () => {
  const urls = CREDITS.flatMap((g) => g.entries.map((e) => e.url));
  const ids = used();
  assert.ok(ids.size >= 10, "the shops use their models");
  for (const path of ids) {
    const id = path.slice(path.indexOf("/") + 1);
    assert.ok(
      existsSync(new URL(`${path}.glb`, MODELS)),
      `${path}.glb is missing`,
    );
    assert.ok(
      urls.includes(
        SKETCHFAB_CREDITS.get(path) ?? `https://polyhaven.com/a/${id}`,
      ),
      `${id} has no credit`,
    );
  }
});
