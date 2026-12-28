// Every Poly Haven model the real food interiors load (`<FoodSet model=...>`)
// ships in public/models/food/ and has a credit. Other venue waves share the
// folder, so files none of these rooms uses are not an error.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CREDITS } from "../../../../../game/core/credits.ts";

const ROOMS = [
  "FilipinoJoint.tsx",
  "BobaMatchaCafe.tsx",
  "UbeBakery.tsx",
  "HaloHaloCafe.tsx",
];
const FOLDER = new URL(
  "../../../../../../public/models/food/",
  import.meta.url,
);

/** The model ids each room's FoodSet elements name. */
function used(): Set<string> {
  const ids = new Set<string>();
  for (const file of ROOMS) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    for (const m of src.matchAll(/<FoodSet[^>]*?model="([^"]+)"/gs))
      if (m[1]) ids.add(m[1]);
  }
  return ids;
}

test("every model a food room loads ships and is credited", () => {
  const urls = CREDITS.flatMap((g) => g.entries.map((e) => e.url));
  for (const id of used()) {
    assert.ok(existsSync(new URL(`${id}.glb`, FOLDER)), `${id}.glb is missing`);
    assert.ok(
      urls.includes(`https://polyhaven.com/a/${id}`),
      `${id} has no credit`,
    );
  }
});
