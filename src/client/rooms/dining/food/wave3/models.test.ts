// Every Poly Haven model the third-wave food rooms load (`<FoodSet>` and
// `<ModelSet>` elements) ships in its folder under public/models/ and has a
// credit. A room that names a missing file would draw nothing for that prop.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CREDITS } from "../../../../../game/core/credits.ts";

const ROOMS = [
  "outdoors/KamayanHall.tsx",
  "dining/EspressoLab.tsx",
  "dining/SkateDiner.tsx",
  "nightlife/Lune.tsx",
];
const MODELS = new URL("../../../../../../public/models/", import.meta.url);

/** The [folder, id] of each model a room's FoodSet and ModelSet elements name. */
function used(): Set<string> {
  const out = new Set<string>();
  for (const file of ROOMS) {
    const src = readFileSync(
      new URL(`../../../${file}`, import.meta.url),
      "utf8",
    );
    // one chunk per element: from its tag to the next one
    for (const chunk of src.split(/(?=<(?:FoodSet|ModelSet)\b)/).slice(1)) {
      const model = /model="([^"]+)"/.exec(chunk)?.[1];
      if (!model) continue;
      const folder = /folder="([^"]+)"/.exec(chunk)?.[1] ?? "food";
      out.add(`${folder}/${model}`);
    }
  }
  return out;
}

test("every model a third-wave food room loads ships and is credited", () => {
  const urls = CREDITS.flatMap((g) => g.entries.map((e) => e.url));
  const found = used();
  assert.ok(found.size >= 15, "the rooms name their models");
  for (const path of found) {
    const id = path.split("/")[1];
    assert.ok(
      existsSync(new URL(`${path}.glb`, MODELS)),
      `${path}.glb is missing`,
    );
    assert.ok(
      urls.includes(`https://polyhaven.com/a/${id}`),
      `${id} has no credit`,
    );
  }
});
